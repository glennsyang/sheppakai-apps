// Test-only: the Household push wired like production (real Push Sender, real subscription
// store over the test database) with a fake transport that records what each device received.
// Point `#lib/server/push/index.js` at it from the test file:
//
//   const state = vi.hoisted(() => ({ db: undefined as unknown, pushes: [] as SentPush[] }));
//   vi.mock('#lib/server/push/index.js', async () =>
//     (await import('#lib/server/push/test-push.js')).testPushModule(() => state.db, state.pushes));
import {
	createDrizzlePushSubscriptionStore,
	createPushSetup,
	type PushTransport
} from '@sheppakai/shared/web-push';

import { pushSubscription } from '../db/schema';
import type { TestDb } from '../db/test-db';
import { createHouseholdPush, listHouseholdMemberIds } from './household';

/** One push a device received: its endpoint and the decoded payload. */
export interface SentPush {
	endpoint: string;
	payload: { title: string; body: string; url: string; tag?: string };
	urgency?: string;
}

const silentLogger = { info() {}, warn() {}, error() {} };

export function testPushModule(getDb: () => TestDb | undefined, sent: SentPush[]) {
	const db = (): TestDb => {
		const current = getDb();
		if (!current) throw new Error('testPushModule: test database not set');
		return current;
	};
	const transport: PushTransport = {
		async send(subscription, payload, options) {
			sent.push({
				endpoint: subscription.endpoint,
				payload: JSON.parse(payload),
				urgency: options.urgency
			});
			return { statusCode: 201 };
		}
	};
	const { vapidPublicKey, pushSubscriptions, pushSender } = createPushSetup({
		publicKey: 'test-public',
		privateKey: 'test-private',
		contactEmail: 'test@example.com',
		store: createDrizzlePushSubscriptionStore(db, pushSubscription),
		transport,
		logger: silentLogger
	});
	return {
		vapidPublicKey,
		pushSubscriptions,
		pushSender,
		householdPush: createHouseholdPush({
			sender: pushSender,
			listMemberIds: () => listHouseholdMemberIds(db()),
			logger: silentLogger
		})
	};
}
