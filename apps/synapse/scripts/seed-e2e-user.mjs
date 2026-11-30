// Seeds the Playwright e2e test user (tests/e2e/auth.setup.ts) into DATABASE_URL.
// Used by the `e2e` job in .github/workflows/pr-check.yml against a throwaway database.
//
// Public sign-up is disabled (packages/shared/src/auth-config.ts), so the user is inserted
// directly. The password goes through better-auth's own hashPassword, the hasher its sign-in
// verifies against. The user is pre-verified so sign-in doesn't send a verification email.
import { randomUUID } from 'node:crypto';

import { hashPassword } from 'better-auth/crypto';
import Database from 'better-sqlite3';

const { DATABASE_URL, E2E_USER_EMAIL, E2E_USER_PASSWORD } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
if (!E2E_USER_EMAIL || !E2E_USER_PASSWORD) {
	throw new Error('E2E_USER_EMAIL and E2E_USER_PASSWORD must be set');
}

const db = new Database(DATABASE_URL.replace(/^file:\/\//, ''));
try {
	const existing = db.prepare('SELECT id FROM user WHERE email = ?').get(E2E_USER_EMAIL);
	if (existing) {
		console.log(`E2E user ${E2E_USER_EMAIL} already exists; skipping`);
	} else {
		const userId = randomUUID();
		const now = Math.floor(Date.now() / 1000);
		const password = await hashPassword(E2E_USER_PASSWORD);
		db.transaction(() => {
			db.prepare(
				'INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)'
			).run(userId, 'E2E User', E2E_USER_EMAIL, now, now);
			db.prepare(
				"INSERT INTO account (id, userId, accountId, providerId, password, createdAt, updatedAt) VALUES (?, ?, ?, 'credential', ?, ?, ?)"
			).run(randomUUID(), userId, userId, password, now, now);
		})();
		console.log(`Seeded E2E user ${E2E_USER_EMAIL}`);
	}
} finally {
	db.close();
}
