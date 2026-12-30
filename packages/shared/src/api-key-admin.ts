import type { ZodValidationSchema } from 'sveltekit-superforms/adapters';
import { message } from 'sveltekit-superforms/server';
import { z } from 'zod';

import { createAdminFormAction } from './admin-form-action';
import { parsePermissions } from './api-scopes';

type WhereClause = {
	field: string;
	value: string | boolean | string[];
	operator?: 'eq' | 'in';
};

interface ApiKeyAdapter {
	findMany<T>(data: {
		model: string;
		where?: WhereClause[];
		select?: string[];
		sortBy?: { field: string; direction: 'asc' | 'desc' };
	}): Promise<T[]>;
	updateMany(data: {
		model: string;
		where: WhereClause[];
		update: Record<string, unknown>;
	}): Promise<number>;
	deleteMany(data: { model: string; where: WhereClause[] }): Promise<number>;
}

interface ApiKeyAuth {
	$context: Promise<{ adapter: ApiKeyAdapter }>;
	api: {
		createApiKey(ctx: {
			body: {
				name: string;
				userId: string;
				permissions: Record<string, string[]>;
				expiresIn?: number;
			};
		}): Promise<{ id: string; key: string }>;
	};
}

type ApiKeyRow = {
	id: string;
	name: string | null;
	start: string | null;
	enabled: boolean;
	permissions: string | null;
	expiresAt: Date | null;
	createdAt: Date;
	lastRequest: Date | null;
	referenceId: string;
};

export type ApiKeyWithOwner = Omit<ApiKeyRow, 'permissions' | 'referenceId'> & {
	permissions: Record<string, string[]> | null;
	ownerId: string;
	ownerName: string;
	ownerEmail: string;
};

// Never select the model's hashed `key` column.
const API_KEY_MODEL = 'apikey';
const LISTED_FIELDS: (keyof ApiKeyRow)[] = [
	'id',
	'name',
	'start',
	'enabled',
	'permissions',
	'expiresAt',
	'createdAt',
	'lastRequest',
	'referenceId'
];

/**
 * `auth.api.listApiKeys` / `deleteApiKey` only touch the calling session's own keys; an admin must
 * reach everyone's.
 */
export function createApiKeyStore(
	auth: Pick<ApiKeyAuth, '$context'>,
	logger: { warn(message: string, meta?: Record<string, unknown>): void }
) {
	const adapter = async () => (await auth.$context).adapter;

	return {
		async listAllWithOwner(): Promise<ApiKeyWithOwner[]> {
			const db = await adapter();
			const keys = await db.findMany<ApiKeyRow>({
				model: API_KEY_MODEL,
				select: LISTED_FIELDS,
				sortBy: { field: 'createdAt', direction: 'desc' }
			});
			const ownerIds = [...new Set(keys.map((key) => key.referenceId))];
			const owners =
				ownerIds.length > 0
					? await db.findMany<{ id: string; name: string; email: string }>({
							model: 'user',
							where: [{ field: 'id', operator: 'in', value: ownerIds }],
							select: ['id', 'name', 'email']
						})
					: [];
			const ownersById = new Map(owners.map((owner) => [owner.id, owner]));

			// Copied field by field: not every adapter honours `select`, and the hashed `key` must never
			// reach the page.
			return keys.flatMap((key) => {
				const owner = ownersById.get(key.referenceId);
				if (!owner) return [];
				const permissions = parsePermissions(key.permissions);
				if (key.permissions && !permissions) {
					logger.warn('API key has unreadable stored permissions', { keyId: key.id });
				}
				return [
					{
						id: key.id,
						name: key.name,
						start: key.start,
						enabled: key.enabled,
						permissions,
						expiresAt: key.expiresAt,
						createdAt: key.createdAt,
						lastRequest: key.lastRequest,
						ownerId: owner.id,
						ownerName: owner.name,
						ownerEmail: owner.email
					}
				];
			});
		},

		async deleteById(keyId: string): Promise<boolean> {
			const db = await adapter();
			return (
				(await db.deleteMany({ model: API_KEY_MODEL, where: [{ field: 'id', value: keyId }] })) > 0
			);
		},

		/** Disabled rather than deleted, so the admin page still shows what the user had. */
		async disableForUser(userId: string): Promise<number> {
			const db = await adapter();
			return db.updateMany({
				model: API_KEY_MODEL,
				where: [
					{ field: 'referenceId', value: userId },
					{ field: 'enabled', value: true }
				],
				update: { enabled: false, updatedAt: new Date() }
			});
		}
	};
}

/** Better Auth key ids are plain strings, not UUIDs. */
export const revokeApiKeySchema = z.object({
	id: z.string().min(1, 'API key ID is required')
});

export type CreateApiKeyInput = { name: string; scopes: string[]; expiresInDays?: number };

export type CreateApiKeySchema = ZodValidationSchema & z.ZodType<CreateApiKeyInput>;

const EXPIRY_MESSAGE = 'Enter a whole number of days from 1 to 365';

/** Without `defaultExpiresInDays`, a key with no expiry entered never expires. */
export function createApiKeySchema<const Scopes extends readonly [string, ...string[]]>(
	scopes: Scopes,
	{ defaultExpiresInDays }: { defaultExpiresInDays?: number } = {}
) {
	const expiresInDays = z.coerce
		.number(EXPIRY_MESSAGE)
		.int(EXPIRY_MESSAGE)
		.min(1, EXPIRY_MESSAGE)
		.max(365, EXPIRY_MESSAGE);

	return z.object({
		name: z.string().min(1, 'Name is required').max(100, 'Name must be at most 100 characters'),
		scopes: z.array(z.enum(scopes)).min(1, 'Select at least one scope'),
		expiresInDays:
			defaultExpiresInDays === undefined
				? expiresInDays.optional()
				: expiresInDays.default(defaultExpiresInDays)
	});
}

interface ApiKeyAdminActionsDeps<S extends CreateApiKeySchema> {
	auth: Pick<ApiKeyAuth, 'api'>;
	store: Pick<ReturnType<typeof createApiKeyStore>, 'deleteById'>;
	isAdminUser: (user: { id: string; role?: string | null }) => boolean;
	logger: {
		info(message: string, meta?: Record<string, unknown>): void;
		error(message: string, error?: unknown): void;
	};
	createSchema: S;
	toPermissions: (scopes: string[]) => Record<string, string[]>;
}

export function createApiKeyAdminActions<S extends CreateApiKeySchema>(
	deps: ApiKeyAdminActionsDeps<S>
) {
	const { auth, store, logger } = deps;
	const adminAction = createAdminFormAction(deps.isAdminUser);

	return {
		createApiKey: adminAction(deps.createSchema, async (_event, form, user) => {
			// `S` is constrained to parse to CreateApiKeyInput, but superforms' Infer<S> can't be
			// resolved while S is generic, so TypeScript sees `{}`.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generic Infer<S>, see above
			const data = form.data as unknown as CreateApiKeyInput;
			try {
				// No `headers`: the plugin rejects server-only fields like `permissions` on a session-based
				// call. The admin guard above is the authorization.
				const created = await auth.api.createApiKey({
					body: {
						name: data.name,
						userId: user.id,
						permissions: deps.toPermissions(data.scopes),
						expiresIn: data.expiresInDays ? data.expiresInDays * 86400 : undefined
					}
				});
				logger.info('API key created', { keyId: created.id, scopes: data.scopes });

				// The plaintext key is only ever returned here, once.
				form.message = {
					type: 'success',
					text: 'API key created. Copy it now — it will not be shown again.'
				};
				return { form, apiKey: created.key };
			} catch (error) {
				logger.error('Failed to create API key', error);
				return message(
					form,
					{ type: 'error', text: 'Failed to create API key. Please try again.' },
					{ status: 500 }
				);
			}
		}),

		revokeApiKey: adminAction(
			revokeApiKeySchema,
			async (_event, form, user) => {
				try {
					if (!(await store.deleteById(form.data.id))) {
						return message(form, { type: 'error', text: 'API key not found.' }, { status: 404 });
					}
					logger.info('API key revoked', { keyId: form.data.id, revokedBy: user.id });
				} catch (error) {
					logger.error('Failed to revoke API key', error);
					return message(
						form,
						{ type: 'error', text: 'Failed to revoke API key.' },
						{ status: 500 }
					);
				}
				return message(form, { type: 'success', text: 'API key revoked.' });
			},
			{ invalidMessage: 'API key ID is required' }
		)
	};
}
