import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

interface CreateGetDbOptions<TSchema extends Record<string, unknown>> {
	url: string;
	schema: TSchema;
	logger: { info(message: string): void };
	/** Keep off in production so tokens and passwords never reach the logs. */
	queryLogging: boolean;
}

export function createGetDb<TSchema extends Record<string, unknown>>(
	options: CreateGetDbOptions<TSchema>
) {
	const { url, schema, logger, queryLogging } = options;
	let db: ReturnType<typeof drizzle<TSchema>> | null = null;

	function getDb() {
		if (!db) {
			const dbPath = url.replace(/^file:\/\//, '');
			mkdirSync(dirname(dbPath), { recursive: true });

			const connection = new Database(dbPath);
			// WAL lets reads run alongside a write. Restores must move the -wal/-shm files aside
			// (docs/BACKUP_RESTORE.md).
			connection.pragma('journal_mode = WAL');
			db = drizzle(connection, { schema, logger: queryLogging });
		}

		return db;
	}

	const shutdown = () => {
		if (db) {
			logger.info('Closing SQLite connection');
			db.$client.close();
		}
		process.exit(0);
	};

	process.on('SIGTERM', shutdown);
	process.on('SIGINT', shutdown);

	return getDb;
}
