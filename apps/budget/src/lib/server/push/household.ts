import type { PushNotification, PushSender, PushSendResult } from '@sheppakai/shared/web-push';
import { eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';

import type * as schema from '../db/schema';
import { user } from '../db/schema';

/**
 * Every Household member who can sign in. Budget data belongs to the Household, so an alert about
 * it goes to all of them, whoever wrote the change. Banned users are left out.
 */
export function listHouseholdMemberIds(db: BetterSQLite3Database<typeof schema>): string[] {
	return db
		.select({ id: user.id })
		.from(user)
		.where(eq(user.banned, false))
		.all()
		.map((row) => row.id);
}

interface HouseholdPushDeps {
	sender: Pick<PushSender, 'sendToUser'>;
	listMemberIds: () => string[] | Promise<string[]>;
	logger: { error(message: string, error?: unknown, meta?: Record<string, unknown>): void };
}

/**
 * Sends one Push Notification to every Household member's devices. Members with no device are
 * skipped by the Push Sender. Never throws: the expense write that raised the alert carries on.
 */
export function createHouseholdPush({ sender, listMemberIds, logger }: HouseholdPushDeps) {
	return {
		async sendToHousehold(notification: PushNotification): Promise<PushSendResult> {
			const total: PushSendResult = { delivered: 0, removed: 0, failed: 0 };
			let memberIds: string[];
			try {
				memberIds = await listMemberIds();
			} catch (error) {
				logger.error('Failed to list Household members for push', error);
				return total;
			}

			const results = await Promise.all(
				memberIds.map((userId) => sender.sendToUser(userId, notification))
			);
			for (const result of results) {
				total.delivered += result.delivered;
				total.removed += result.removed;
				total.failed += result.failed;
			}
			return total;
		}
	};
}
