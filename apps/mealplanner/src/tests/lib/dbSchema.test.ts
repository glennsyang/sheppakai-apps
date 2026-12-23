import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { describe, expect, it } from 'vitest';

import { rateLimit, user } from '../../lib/server/db/schema';

// better-auth's DB-backed rate limiter only runs in production; without this table every auth
// request 500s there.
describe('rateLimit table (better-auth rate limiting)', () => {
	it('exposes the columns better-auth expects, by property name', () => {
		expect(Object.keys(getTableColumns(rateLimit)).sort()).toEqual([
			'count',
			'id',
			'key',
			'lastRequest'
		]);
	});

	it('maps to snake_case columns and keeps `key` unique', () => {
		const { columns } = getTableConfig(rateLimit);
		const lastRequest = columns.find((c) => c.name === 'last_request');
		const key = columns.find((c) => c.name === 'key');

		expect(lastRequest).toBeDefined();
		expect(key?.isUnique).toBe(true);
	});
});

// better-auth's admin plugin reads and writes these columns by name.
describe('user table admin-plugin columns', () => {
	it('exposes `role`, `banned`, `banReason` and `banExpires` by property name', () => {
		const keys = Object.keys(getTableColumns(user));
		expect(keys).toContain('role');
		expect(keys).toContain('banned');
		expect(keys).toContain('banReason');
		expect(keys).toContain('banExpires');
	});

	it('maps role/banned to snake_case NOT NULL columns with user/false defaults', () => {
		const { columns } = getTableConfig(user);
		const role = columns.find((c) => c.name === 'role');
		const banned = columns.find((c) => c.name === 'banned');

		expect(role?.notNull).toBe(true);
		expect(role?.default).toBe('user');
		expect(banned?.notNull).toBe(true);
		expect(banned?.default).toBe(false);
	});

	it('maps ban_reason / ban_expires to nullable snake_case columns', () => {
		const { columns } = getTableConfig(user);
		const banReason = columns.find((c) => c.name === 'ban_reason');
		const banExpires = columns.find((c) => c.name === 'ban_expires');

		expect(banReason).toBeDefined();
		expect(banReason?.notNull).toBe(false);
		expect(banExpires).toBeDefined();
		expect(banExpires?.notNull).toBe(false);
	});
});
