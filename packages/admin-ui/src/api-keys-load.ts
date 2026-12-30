import type {
	ApiKeyWithOwner,
	CreateApiKeyInput,
	CreateApiKeySchema
} from '@sheppakai/shared/api-key-admin';
import type { SuperValidated } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { superValidate } from 'sveltekit-superforms/server';

export interface ApiKeysData {
	apiKeys: ApiKeyWithOwner[];
	createForm: SuperValidated<CreateApiKeyInput>;
	loadError?: string;
}

export function createApiKeysLoad(deps: {
	/** Must throw or redirect for anyone who isn't an admin. */
	assertAdmin: (locals: App.Locals) => unknown;
	store: { listAllWithOwner: () => Promise<ApiKeyWithOwner[]> };
	createSchema: CreateApiKeySchema;
	logger: { error(message: string, error?: unknown): void };
}) {
	const { assertAdmin, store, createSchema, logger } = deps;

	return async function load({ locals }: { locals: App.Locals }): Promise<ApiKeysData> {
		// Layout and page loads run in parallel, so the layout's guard isn't enough here.
		assertAdmin(locals);

		const createForm = await superValidate(zod4(createSchema), { id: 'createApiKey' });

		try {
			return { apiKeys: await store.listAllWithOwner(), createForm };
		} catch (error) {
			logger.error('Failed to load API keys', error);
			return {
				apiKeys: [],
				createForm,
				loadError: 'Failed to load API keys. Please try refreshing the page.'
			};
		}
	};
}
