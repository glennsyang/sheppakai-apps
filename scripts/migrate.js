// Uses drizzle-orm's migrator, not the drizzle-kit CLI, so drizzle-kit can stay a devDependency.
// Both track migrations in the same __drizzle_migrations table.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

const dbPath = DATABASE_URL.replace(/^file:\/\//, '');

const dir = dirname(dbPath);
mkdirSync(dir, { recursive: true });

const migrationsFolder = resolve(
	dirname(fileURLToPath(import.meta.url)),
	'../src/lib/server/db/migrations'
);

console.log(`Applying migrations to ${dbPath} from ${migrationsFolder}`);

const connection = new Database(dbPath);
try {
	// Must run before migrate() opens its transaction, where SQLite ignores this pragma (including
	// the one drizzle-kit emits). With FKs on, a table rebuild's DROP TABLE would fail or cascade and
	// wipe child rows.
	connection.pragma('foreign_keys = OFF');
	migrate(drizzle(connection), { migrationsFolder });
	connection.pragma('foreign_keys = ON');

	// Surface broken references now instead of failing silently later at runtime.
	const fkViolations = connection.pragma('foreign_key_check');
	if (fkViolations.length > 0) {
		console.error('foreign_key_check found violations after migration:', fkViolations);
		throw new Error(
			`Post-migration foreign_key_check failed with ${fkViolations.length} violation(s)`
		);
	}
} finally {
	connection.close();
}

console.log('Migrations applied successfully');
