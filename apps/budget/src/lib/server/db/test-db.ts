// Test-only. Point `getDb` at it from the test file:
//   const state = vi.hoisted(() => ({ db: undefined as unknown }));
//   vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
//   beforeEach(() => { state.db = createTestDb(); });
import { fileURLToPath } from 'node:url';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

import * as schema from './schema';

export type TestDb = ReturnType<typeof drizzle<typeof schema>>;

const migrationsFolder = fileURLToPath(new URL('./migrations', import.meta.url));

export const TEST_USER = { id: 'user-a', name: 'Ada', email: 'ada@example.com' };

export function createTestDb(): TestDb {
	const db = drizzle(new Database(':memory:'), { schema });
	migrate(db, { migrationsFolder });

	db.insert(schema.user)
		.values({ ...TEST_USER, emailVerified: true, role: 'admin' })
		.run();
	db.insert(schema.category)
		.values([
			{ id: 'cat-groceries', name: 'Groceries', description: '' },
			{ id: 'cat-business', name: 'Business', description: '' }
		])
		.run();

	return db;
}

export function ids(rows: { id: string }[]): string[] {
	return rows.map((row) => row.id);
}
