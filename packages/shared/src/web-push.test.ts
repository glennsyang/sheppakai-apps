import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	createPushSender,
	createPushSetup,
	type NewPushSubscription,
	type PushSubscriptionStore,
	type PushTransport,
	type StoredPushSubscription
} from './web-push';

const VAPID = {
	publicKey: 'test-public-key',
	privateKey: 'test-private-key',
	subject: 'mailto:noreply@example.com'
};

function createMemoryStore(rows: NewPushSubscription[] = []): PushSubscriptionStore & {
	rows: StoredPushSubscription[];
} {
	const store = {
		rows: [] as StoredPushSubscription[],
		async listByUser(userId: string) {
			return store.rows.filter((row) => row.userId === userId);
		},
		async upsert(subscription: NewPushSubscription) {
			store.rows = store.rows.filter((row) => row.endpoint !== subscription.endpoint);
			store.rows.push({ ...subscription, createdAt: new Date() });
		},
		async deleteByEndpoint(endpoint: string, userId?: string) {
			store.rows = store.rows.filter(
				(row) => row.endpoint !== endpoint || (userId !== undefined && row.userId !== userId)
			);
		}
	};
	for (const row of rows) void store.upsert(row);
	return store;
}

function device(userId: string, name: string): NewPushSubscription {
	return {
		userId,
		endpoint: `https://push.example.com/${name}`,
		p256dh: `${name}-p256dh`,
		auth: `${name}-auth`,
		userAgent: null
	};
}

type Sent = { endpoint: string; payload: string; urgency: string | undefined };

/** Records each send; answers with the status mapped to the endpoint (default 201). */
function createFakeTransport(statuses: Record<string, number | Error> = {}) {
	const sent: Sent[] = [];
	const transport: PushTransport = {
		async send(subscription, payload, options) {
			sent.push({ endpoint: subscription.endpoint, payload, urgency: options.urgency });
			const answer = statuses[subscription.endpoint] ?? 201;
			if (answer instanceof Error) throw answer;
			return { statusCode: answer };
		}
	};
	return { transport, sent };
}

const logger = {
	info: vi.fn<(message: string, meta?: Record<string, unknown>) => void>(),
	warn: vi.fn<(message: string, meta?: Record<string, unknown>) => void>(),
	error: vi.fn<(message: string, error?: unknown, meta?: Record<string, unknown>) => void>()
};

beforeEach(() => {
	vi.clearAllMocks();
});

const notification = { title: 'Hello', body: 'World', url: '/dashboard' };

describe('createPushSender().sendToUser', () => {
	it("sends to every one of the user's devices and none of another user's", async () => {
		const store = createMemoryStore([
			device('user-1', 'phone'),
			device('user-1', 'laptop'),
			device('user-2', 'tablet')
		]);
		const { transport, sent } = createFakeTransport();
		const sender = createPushSender({ vapid: VAPID, store, transport, logger });

		const result = await sender.sendToUser('user-1', notification);

		expect(sent.map((s) => s.endpoint).sort()).toEqual([
			'https://push.example.com/laptop',
			'https://push.example.com/phone'
		]);
		expect(JSON.parse(sent[0].payload)).toEqual({
			title: 'Hello',
			body: 'World',
			url: '/dashboard'
		});
		expect(result).toEqual({ delivered: 2, removed: 0, failed: 0 });
	});

	it.each([404, 410])('deletes a subscription the push service answers %i for', async (status) => {
		const store = createMemoryStore([device('user-1', 'phone'), device('user-1', 'gone')]);
		const { transport } = createFakeTransport({ 'https://push.example.com/gone': status });
		const sender = createPushSender({ vapid: VAPID, store, transport, logger });

		const result = await sender.sendToUser('user-1', notification);

		expect(store.rows.map((row) => row.endpoint)).toEqual(['https://push.example.com/phone']);
		expect(result).toEqual({ delivered: 1, removed: 1, failed: 0 });
	});

	it.each([
		['a 500', 500],
		['a timeout', new Error('Socket timeout')]
	])('keeps the subscription and logs on %s', async (_label, answer) => {
		const store = createMemoryStore([device('user-1', 'phone')]);
		const { transport } = createFakeTransport({ 'https://push.example.com/phone': answer });
		const sender = createPushSender({ vapid: VAPID, store, transport, logger });

		const result = await sender.sendToUser('user-1', notification);

		expect(store.rows).toHaveLength(1);
		expect(result).toEqual({ delivered: 0, removed: 0, failed: 1 });
		expect(logger.error).toHaveBeenCalledWith(
			'Push notification failed',
			expect.anything(),
			expect.objectContaining({ userId: 'user-1' })
		);
	});

	it('shortens a body that would push the payload past the size limit', async () => {
		const store = createMemoryStore([device('user-1', 'phone')]);
		const { transport, sent } = createFakeTransport();
		const sender = createPushSender({ vapid: VAPID, store, transport, logger });
		// Multi-byte characters, so a character count alone would overshoot the byte limit.
		const longBody = 'Visit Ana — café at 10 ✅\n'.repeat(400);

		await sender.sendToUser('user-1', { ...notification, body: longBody });

		const payload = sent[0].payload;
		// 4096-byte Web Push record, minus aes128gcm overhead (103 bytes), with headroom.
		expect(new TextEncoder().encode(payload).length).toBeLessThanOrEqual(3800);
		const { body } = JSON.parse(payload) as { body: string };
		expect(body.endsWith('…open the app for more')).toBe(true);
		expect(body.startsWith('Visit Ana — café at 10 ✅\nVisit Ana')).toBe(true);
	});

	it.each([
		['no VAPID details', null],
		['blank VAPID keys', { publicKey: '', privateKey: '', subject: 'mailto:noreply@example.com' }]
	])('sends nothing and logs when there are %s', async (_label, vapid) => {
		const store = createMemoryStore([device('user-1', 'phone')]);
		const { transport, sent } = createFakeTransport();
		const sender = createPushSender({ vapid, store, transport, logger });

		const result = await sender.sendToUser('user-1', notification);

		expect(sent).toEqual([]);
		expect(result).toEqual({ delivered: 0, removed: 0, failed: 0 });
		expect(logger.info).toHaveBeenCalledWith(
			'Push notifications disabled (VAPID keys unset); skipping',
			{ title: 'Hello' }
		);
	});

	it('logs instead of throwing when the subscription store fails', async () => {
		const store = createMemoryStore();
		store.listByUser = () => Promise.reject(new Error('database is locked'));
		const { transport } = createFakeTransport();
		const sender = createPushSender({ vapid: VAPID, store, transport, logger });

		const result = await sender.sendToUser('user-1', notification);

		expect(result).toEqual({ delivered: 0, removed: 0, failed: 0 });
		expect(logger.error).toHaveBeenCalledWith(
			'Failed to load push subscriptions',
			expect.any(Error),
			{ userId: 'user-1' }
		);
	});
});

describe('createPushSetup', () => {
	it('exposes the public key and sends with the VAPID keys and mailto contact', async () => {
		const store = createMemoryStore([device('ana', 'phone')]);
		const { transport } = createFakeTransport();
		const send = vi.spyOn(transport, 'send');

		const push = createPushSetup({
			publicKey: 'test-public-key',
			privateKey: 'test-private-key',
			contactEmail: 'noreply@example.com',
			store,
			logger,
			transport
		});

		expect(push.vapidPublicKey).toBe('test-public-key');
		expect(push.pushSubscriptions).toBe(store);
		expect(await push.pushSender.sendToUser('ana', notification)).toEqual({
			delivered: 1,
			removed: 0,
			failed: 0
		});
		expect(send.mock.calls[0]?.[2].vapid).toEqual(VAPID);
	});

	it.each([
		['public key', { publicKey: undefined }],
		['private key', { privateKey: '' }],
		['contact email', { contactEmail: undefined }]
	])('turns push off (no public key, no-op sender) without a %s', async (_, missing) => {
		const store = createMemoryStore([device('ana', 'phone')]);
		const { transport, sent } = createFakeTransport();

		const push = createPushSetup({
			publicKey: 'test-public-key',
			privateKey: 'test-private-key',
			contactEmail: 'noreply@example.com',
			...missing,
			store,
			logger,
			transport
		});

		expect(push.vapidPublicKey).toBeNull();
		expect(await push.pushSender.sendToUser('ana', notification)).toEqual({
			delivered: 0,
			removed: 0,
			failed: 0
		});
		expect(sent).toEqual([]);
	});
});
