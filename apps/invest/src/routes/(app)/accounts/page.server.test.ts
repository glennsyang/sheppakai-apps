import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import { user as userTable } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions, load } from './+page.server';

type LoadResult = {
	accounts: { id: string; name: string; type: string; baseCurrency: string }[];
	loadError?: string;
};

// `load` is auto-wrapped by @sentry/sveltekit, which reads `event.request` / `event.route`.
function runLoad(user = TEST_USER) {
	const event = {
		locals: { user },
		request: new Request('https://invest.example.com/accounts'),
		url: new URL('https://invest.example.com/accounts'),
		route: { id: '/(app)/accounts' }
	};
	return (load as unknown as (e: typeof event) => Promise<LoadResult>)(event);
}

async function loadAccounts(user = TEST_USER) {
	return (await runLoad(user)).accounts;
}

function post(action: keyof typeof actions, fields: Record<string, string>, user = TEST_USER) {
	return runAction(actions[action], actionEvent('/accounts', action, fields, { user }));
}

const OTHER_USER = { id: 'user-b', name: 'Bea', email: 'bea@example.com' };

beforeEach(() => {
	const db = createTestDb();
	db.insert(userTable).values(OTHER_USER).run();
	state.db = db;
});

describe('createAccount', () => {
	it('creates an Account that the page then lists with its type and currency', async () => {
		const result = await post('createAccount', {
			name: 'Questrade TFSA',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([
			{ name: 'Questrade TFSA', type: 'tfsa', baseCurrency: 'CAD' }
		]);
	});

	it.each([
		['type', { name: 'Margin', type: 'margin', baseCurrency: 'CAD' }],
		['baseCurrency', { name: 'Euro', type: 'other', baseCurrency: 'EUR' }],
		['name', { name: '   ', type: 'tfsa', baseCurrency: 'CAD' }]
	])('refuses a bad %s with a 400 and creates nothing', async (field, fields) => {
		const result = await post('createAccount', fields);

		expect(result.status).toBe(400);
		expect(result.data?.form.errors[field]).toBeDefined();
		expect(await loadAccounts()).toEqual([]);
	});
});

async function createAccount(name: string, user = TEST_USER) {
	await post('createAccount', { name, type: 'rrsp', baseCurrency: 'USD' }, user);
	const account = (await loadAccounts(user)).find((a) => a.name === name);
	if (!account) throw new Error(`Account ${name} was not created`);
	return account;
}

describe('updateAccount', () => {
	it('renames the Account and corrects its type and currency', async () => {
		const account = await createAccount('RRSP');

		const result = await post('updateAccount', {
			id: account.id,
			name: 'Spousal TFSA',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([
			{ id: account.id, name: 'Spousal TFSA', type: 'tfsa', baseCurrency: 'CAD' }
		]);
	});

	it('refuses a type outside the list with a 400 and leaves the Account alone', async () => {
		const account = await createAccount('RRSP');

		const result = await post('updateAccount', {
			id: account.id,
			name: 'RRSP',
			type: 'margin',
			baseCurrency: 'USD'
		});

		expect(result.status).toBe(400);
		expect(await loadAccounts()).toMatchObject([{ type: 'rrsp' }]);
	});

	it("refuses another user's Account with a 404", async () => {
		const theirs = await createAccount('Their RRSP', OTHER_USER);

		const result = await post('updateAccount', {
			id: theirs.id,
			name: 'Mine now',
			type: 'tfsa',
			baseCurrency: 'CAD'
		});

		expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
		expect(await loadAccounts(OTHER_USER)).toMatchObject([{ name: 'Their RRSP' }]);
	});
});

describe('deleteAccount', () => {
	it('deletes the Account so the page no longer lists it', async () => {
		const keep = await createAccount('TFSA');
		const gone = await createAccount('FHSA');

		const result = await post('deleteAccount', { id: gone.id });

		expect(result).toMatchObject({ form: { message: { type: 'success' } } });
		expect(await loadAccounts()).toMatchObject([{ id: keep.id }]);
	});

	it("refuses another user's Account with a 404 and never lists it", async () => {
		const theirs = await createAccount('Their TFSA', OTHER_USER);

		const result = await post('deleteAccount', { id: theirs.id });

		expect(result).toMatchObject({ status: 404, data: { form: { message: { type: 'error' } } } });
		expect(await loadAccounts()).toEqual([]);
		expect(await loadAccounts(OTHER_USER)).toMatchObject([{ id: theirs.id }]);
	});
});

describe('load', () => {
	it('shows a load error instead of failing the page when the database is unavailable', async () => {
		state.db = undefined;

		expect(await runLoad()).toMatchObject({ accounts: [], loadError: expect.any(String) });
	});
});
