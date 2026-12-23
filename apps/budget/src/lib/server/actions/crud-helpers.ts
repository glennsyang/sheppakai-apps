import { ApiWriteError } from '@sheppakai/shared/api-write';
import type { RequestEvent } from '@sveltejs/kit';
import { eq, getTableColumns } from 'drizzle-orm';
import type { SQLiteTableWithColumns } from 'drizzle-orm/sqlite-core';
import { message, type SuperValidated, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { z, ZodType } from 'zod';

import { idSchema } from '#lib/formSchemas/index.js';
import { getDb } from '#lib/server/db/index.js';
import { withUpdatedAt } from '#lib/server/db/utils.js';
import { logger } from '#lib/server/logger.js';

import { requireAuth } from './auth-guard';
import { invalidForm } from './form-responses';
import { type CrudMessages, getCrudMessage } from './messages';

// Drizzle's SQLiteTableWithColumns constraint requires `any`.
type AnyZodSchema = ZodType<Record<string, unknown>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySQLiteTable = SQLiteTableWithColumns<any>;
type InferSchemaType<TSchema extends AnyZodSchema> = z.infer<TSchema>;
type InferInsertType<TTable extends AnySQLiteTable> = TTable['$inferInsert'];

/** Rejects the request with a 400 banner shown to the user; a thrown error is a 500. */
type HookError = { error: string };

type MessageStatus = NonNullable<NonNullable<Parameters<typeof message>[2]>['status']>;

function isErrorStatus(code: number): code is MessageStatus {
	return Number.isInteger(code) && code >= 400 && code <= 599;
}

function isHookError(value: unknown): value is HookError {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as { error?: unknown }).error === 'string'
	);
}

interface FormConfig<TSchema extends AnyZodSchema> {
	schema: TSchema;

	entityName: string;

	messages?: CrudMessages;
}

type CreateWrite<TSchema extends AnyZodSchema> = (
	data: InferSchemaType<TSchema>,
	userId: string
) => unknown;

type UpdateWrite<TSchema extends AnyZodSchema> = (
	id: string,
	data: InferSchemaType<TSchema>,
	userId: string
) => unknown;

type DeleteWrite = (id: string, userId: string) => unknown;

type Operation = 'create' | 'update' | 'delete';

async function runWrite<TForm extends Record<string, unknown>>(
	form: SuperValidated<TForm>,
	operation: Operation,
	config: Pick<FormConfig<AnyZodSchema>, 'entityName' | 'messages'>,
	write: () => unknown,
	logFields?: Record<string, unknown>
) {
	try {
		const result = await write();
		if (isHookError(result)) {
			return message(form, { type: 'error', text: result.error }, { status: 400 });
		}
		logger.info(`${config.entityName} ${operation}d successfully`, logFields);
	} catch (error) {
		if (error instanceof ApiWriteError) {
			return message(
				form,
				{ type: 'error', text: error.message },
				{ status: isErrorStatus(error.status) ? error.status : 400 }
			);
		}
		logger.error(`Failed to ${operation} ${config.entityName.toLowerCase()}`, error);
		return message(
			form,
			{
				type: 'error',
				text: getCrudMessage(`${operation}Error`, config.entityName, config.messages)
			},
			{ status: 500 }
		);
	}

	return message(form, {
		type: 'success',
		text: getCrudMessage(`${operation}Success`, config.entityName, config.messages)
	});
}

export function writeCreateAction<TSchema extends AnyZodSchema>(
	config: FormConfig<TSchema>,
	write: CreateWrite<TSchema>
) {
	return requireAuth(async (event: RequestEvent, user) => {
		const form = await superValidate(event.request, zod4(config.schema));
		if (!form.valid) return invalidForm(form);

		// superforms types `form.data` as its own Infer<TSchema>, which TypeScript can't relate
		// to z.infer<TSchema> while TSchema is generic. Both name the same parsed output.
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generic Infer<TSchema>, see above
		const data = form.data as InferSchemaType<TSchema>;
		return runWrite(form, 'create', config, () => write(data, user.id));
	});
}

export function writeUpdateAction<TSchema extends AnyZodSchema>(
	config: FormConfig<TSchema>,
	write: UpdateWrite<TSchema>
) {
	return requireAuth(async (event: RequestEvent, user) => {
		const form = await superValidate(event.request, zod4(config.schema));
		if (!form.valid) return invalidForm(form);

		const recordId = (form.data as Record<string, unknown> & { id?: string }).id;
		if (!recordId) return invalidForm(form, 'ID is required for update');

		// See writeCreateAction: superforms' Infer<TSchema> vs z.infer<TSchema>.
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generic Infer<TSchema>, see writeCreateAction
		const data = form.data as InferSchemaType<TSchema>;
		return runWrite(form, 'update', config, () => write(recordId, data, user.id), {
			id: recordId
		});
	});
}

export function writeDeleteAction(
	config: Pick<FormConfig<AnyZodSchema>, 'entityName' | 'messages'>,
	write: DeleteWrite
) {
	return requireAuth(async (event: RequestEvent, user) => {
		const form = await superValidate(event.request, zod4(idSchema));
		if (!form.valid) return invalidForm(form);

		return runWrite(form, 'delete', config, () => write(form.data.id, user.id), {
			id: form.data.id,
			userId: user.id
		});
	});
}

export function createWriteActions<TSchema extends AnyZodSchema>(
	config: FormConfig<TSchema> & {
		create: CreateWrite<TSchema>;
		update: UpdateWrite<TSchema>;
		delete: DeleteWrite;
	}
) {
	return {
		create: writeCreateAction(config, config.create),
		update: writeUpdateAction(config, config.update),
		delete: writeDeleteAction(config, config.delete)
	};
}

interface CrudConfig<
	TSchema extends AnyZodSchema,
	TTable extends AnySQLiteTable
> extends FormConfig<TSchema> {
	table: TTable;

	transformCreate?: (
		data: InferSchemaType<TSchema>,
		userId: string
	) => Partial<InferInsertType<TTable>>;

	transformUpdate?: (
		data: InferSchemaType<TSchema>,
		userId: string
	) => Partial<InferInsertType<TTable>>;

	beforeCreate?: (data: InferSchemaType<TSchema>, userId: string) => Promise<void | HookError>;

	beforeUpdate?: (
		id: string,
		data: InferSchemaType<TSchema>,
		userId: string
	) => Promise<void | HookError>;

	beforeDelete?: (id: string, userId: string) => Promise<void | HookError>;
}

type DeleteConfig<TTable extends AnySQLiteTable> = Pick<
	CrudConfig<AnyZodSchema, TTable>,
	'table' | 'entityName' | 'messages' | 'beforeDelete'
>;

function tableInsert<TSchema extends AnyZodSchema, TTable extends AnySQLiteTable>(
	config: CrudConfig<TSchema, TTable>
): CreateWrite<TSchema> {
	return async (data, userId) => {
		if (config.beforeCreate) {
			const rejected = await config.beforeCreate(data, userId);
			if (isHookError(rejected)) return rejected;
		}

		const row = (
			config.transformCreate ? config.transformCreate(data, userId) : { ...data }
		) as Record<string, unknown>;
		delete row.id;
		if (!row.userId) row.userId = userId;

		await getDb()
			.insert(config.table)
			.values(row as InferInsertType<TTable>);
	};
}

function tableUpdate<TSchema extends AnyZodSchema, TTable extends AnySQLiteTable>(
	config: CrudConfig<TSchema, TTable>
): UpdateWrite<TSchema> {
	return async (id, data, userId) => {
		if (config.beforeUpdate) {
			const rejected = await config.beforeUpdate(id, data, userId);
			if (isHookError(rejected)) return rejected;
		}

		const row = (
			config.transformUpdate ? config.transformUpdate(data, userId) : { ...data }
		) as Record<string, unknown>;
		delete row.id;

		const columns = getTableColumns(config.table);
		await getDb()
			.update(config.table)
			.set(withUpdatedAt(row as Partial<InferInsertType<TTable>>))
			.where(eq(columns.id, id));
	};
}

function tableDelete<TTable extends AnySQLiteTable>(config: DeleteConfig<TTable>): DeleteWrite {
	return async (id, userId) => {
		if (config.beforeDelete) {
			const rejected = await config.beforeDelete(id, userId);
			if (isHookError(rejected)) return rejected;
		}

		const columns = getTableColumns(config.table);
		await getDb().delete(config.table).where(eq(columns.id, id));
	};
}

export function createCrudActions<TSchema extends AnyZodSchema, TTable extends AnySQLiteTable>(
	config: CrudConfig<TSchema, TTable>
) {
	return {
		create: createAction(config),
		update: updateAction(config),
		delete: deleteAction(config)
	};
}

export function createAction<TSchema extends AnyZodSchema, TTable extends AnySQLiteTable>(
	config: CrudConfig<TSchema, TTable>
) {
	return writeCreateAction(config, tableInsert(config));
}

export function updateAction<TSchema extends AnyZodSchema, TTable extends AnySQLiteTable>(
	config: CrudConfig<TSchema, TTable>
) {
	return writeUpdateAction(config, tableUpdate(config));
}

export function deleteAction<TTable extends AnySQLiteTable>(config: DeleteConfig<TTable>) {
	return writeDeleteAction(config, tableDelete(config));
}
