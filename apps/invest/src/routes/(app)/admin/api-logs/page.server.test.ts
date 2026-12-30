import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('$app/env/private', () => ({ ADMIN_USER_IDS: '' }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/logger.js', () => ({ logger: { error: vi.fn<() => void>() } }));

import { apiAuditLog, apiKey } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';

import { load } from './+page.server';

const URL_ = 'https://invest.example.com/admin/api-logs';

// Sentry's Vite plugin wraps `load` and reads `event.request`/`url`/`route`.
const loadEvent = (role: string) =>
	({
		locals: { user: { id: TEST_USER.id, role } },
		request: new Request(URL_),
		url: new URL(URL_),
		route: { id: '/(app)/admin/api-logs' }
	}) as never;

let db: ReturnType<typeof createTestDb>;

beforeEach(() => {
	db = createTestDb();
	state.db = db;
});

describe('admin api-logs load', () => {
	it('lists writes newest first, with the key name even after other keys are revoked', async () => {
		db.insert(apiKey)
			.values({ id: 'k1', name: 'Dash', key: 'hash', referenceId: TEST_USER.id })
			.run();
		const write = { userId: TEST_USER.id, method: 'POST', path: '/api/v1/x', statusCode: 201 };
		db.insert(apiAuditLog)
			.values([
				{ ...write, apiKeyId: 'k1', action: 'old', createdAt: new Date('2026-12-01') },
				{ ...write, apiKeyId: 'revoked', action: 'new', createdAt: new Date('2026-12-02') }
			])
			.run();

		const data = await load(loadEvent('admin'));

		expect(data).toMatchObject({
			entries: [
				{ action: 'new', apiKeyName: null, apiKeyExists: false },
				{
					action: 'old',
					apiKeyName: 'Dash',
					apiKeyExists: true
				}
			]
		});
		// `toHaveProperty` compares exactly, so a user row with more than these fields fails.
		expect(data).toHaveProperty('entries.1.user', {
			name: TEST_USER.name,
			email: TEST_USER.email
		});
	});

	it('refuses a non-admin', async () => {
		await expect(load(loadEvent('user'))).rejects.toMatchObject({ status: 403 });
	});
});
