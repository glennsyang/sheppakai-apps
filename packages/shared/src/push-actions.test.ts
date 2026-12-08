import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createPushActions } from './push-actions';
import type {
	NewPushSubscription,
	PushNotification,
	PushSendResult,
	PushSubscriptionStore
} from './web-push';

const store = {
	listByUser: vi.fn<PushSubscriptionStore['listByUser']>(),
	upsert: vi.fn<(subscription: NewPushSubscription) => Promise<void>>(),
	deleteByEndpoint: vi.fn<(endpoint: string, userId?: string) => Promise<void>>()
};
const sender = {
	sendToUser: vi.fn<(userId: string, notification: PushNotification) => Promise<PushSendResult>>()
};
const logger = {
	info: vi.fn<(message: string, meta?: Record<string, unknown>) => void>(),
	error: vi.fn<(message: string, error?: unknown, meta?: Record<string, unknown>) => void>()
};

const actions = createPushActions({ appName: 'Synapse', store, sender, logger });

const currentUser = { id: 'user-1', name: 'Test User', email: 'user@example.com' };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc123';

function post(
	action: string,
	fields: Record<string, string>,
	headers: Record<string, string> = {}
) {
	return new Request(`https://app.example.com/profile?/${action}`, {
		method: 'POST',
		headers,
		body: new URLSearchParams(fields)
	});
}

function run(
	action: keyof typeof actions,
	request: Request,
	user: typeof currentUser | null = currentUser
) {
	return actions[action]({
		request,
		locals: { user },
		getClientAddress: () => '203.0.113.7'
	} as never);
}

beforeEach(() => {
	vi.clearAllMocks();
	store.upsert.mockResolvedValue(undefined);
	store.deleteByEndpoint.mockResolvedValue(undefined);
	sender.sendToUser.mockResolvedValue({ delivered: 1, removed: 0, failed: 0 });
});

describe('subscribePush', () => {
	it("stores this device's subscription for the signed-in user", async () => {
		const result = await run(
			'subscribePush',
			post(
				'subscribePush',
				{ endpoint: ENDPOINT, p256dh: 'p256dh-key', auth: 'auth-secret' },
				{ 'user-agent': 'Mozilla/5.0 (Linux; Android 15) Chrome/140' }
			)
		);

		expect(store.upsert).toHaveBeenCalledWith({
			userId: 'user-1',
			endpoint: ENDPOINT,
			p256dh: 'p256dh-key',
			auth: 'auth-secret',
			userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/140'
		});
		expect(result).toMatchObject({
			form: { message: { type: 'success', text: 'Notifications are on for this device.' } }
		});
	});
});

describe('subscribePush validation', () => {
	it('rejects a non-HTTPS endpoint without storing it', async () => {
		const result = await run(
			'subscribePush',
			post('subscribePush', { endpoint: 'http://evil.example.com', p256dh: 'k', auth: 'a' })
		);

		expect(result).toMatchObject({ status: 400 });
		expect(store.upsert).not.toHaveBeenCalled();
	});

	it('returns 401 when signed out', async () => {
		const result = await run(
			'subscribePush',
			post('subscribePush', { endpoint: ENDPOINT, p256dh: 'k', auth: 'a' }),
			null
		);

		expect(result).toMatchObject({ status: 401 });
		expect(store.upsert).not.toHaveBeenCalled();
	});
});

describe('unsubscribePush', () => {
	it("deletes this device's subscription, only if it is the signed-in user's", async () => {
		const result = await run('unsubscribePush', post('unsubscribePush', { endpoint: ENDPOINT }));

		expect(store.deleteByEndpoint).toHaveBeenCalledWith(ENDPOINT, 'user-1');
		expect(result).toMatchObject({
			form: { message: { type: 'success', text: 'Notifications are off for this device.' } }
		});
	});
});

describe('sendTestPush', () => {
	it('pushes a test notification to the signed-in user', async () => {
		const result = await run('sendTestPush', post('sendTestPush', {}));

		expect(sender.sendToUser).toHaveBeenCalledWith('user-1', {
			title: 'Synapse',
			body: 'Notifications are working.',
			url: '/profile',
			tag: 'push-test'
		});
		expect(result).toMatchObject({
			form: { message: { type: 'success', text: 'Test notification sent.' } }
		});
	});

	it('reports an error when no device received it', async () => {
		sender.sendToUser.mockResolvedValue({ delivered: 0, removed: 1, failed: 0 });

		const result = await run('sendTestPush', post('sendTestPush', {}));

		expect(result).toMatchObject({ status: 502, data: { form: { message: { type: 'error' } } } });
	});
});
