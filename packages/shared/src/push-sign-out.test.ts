import type { SubmitFunction } from '$app/forms';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getPushSubscription } from './push-client';
import { signOutWithPush } from './push-sign-out';

vi.mock('./push-client', () => ({
	getPushSubscription: vi.fn<() => Promise<PushSubscription | null>>()
}));

const ENDPOINT = 'https://push.example.com/phone';

function fakeSubscription(unsubscribe = vi.fn<() => Promise<boolean>>().mockResolvedValue(true)) {
	return { endpoint: ENDPOINT, unsubscribe } as unknown as PushSubscription;
}

async function submit(): Promise<FormData> {
	const formData = new FormData();
	await signOutWithPush({ formData } as Parameters<SubmitFunction>[0]);
	return formData;
}

describe('signOutWithPush', () => {
	beforeEach(() => {
		vi.stubGlobal('navigator', { serviceWorker: {} });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.mocked(getPushSubscription).mockReset();
	});

	it('posts the endpoint and unsubscribes when this device is subscribed', async () => {
		const unsubscribe = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
		vi.mocked(getPushSubscription).mockResolvedValue(fakeSubscription(unsubscribe));

		const formData = await submit();

		expect(formData.get('endpoint')).toBe(ENDPOINT);
		expect(unsubscribe).toHaveBeenCalledOnce();
	});

	it('posts no endpoint when this device has no subscription', async () => {
		vi.mocked(getPushSubscription).mockResolvedValue(null);

		const formData = await submit();

		expect(formData.has('endpoint')).toBe(false);
	});

	it('skips push cleanup when the browser has no service worker support', async () => {
		vi.stubGlobal('navigator', {});

		const formData = await submit();

		expect(formData.has('endpoint')).toBe(false);
		expect(getPushSubscription).not.toHaveBeenCalled();
	});

	it('still signs out when reading the subscription fails', async () => {
		vi.mocked(getPushSubscription).mockRejectedValue(new Error('no registration'));

		const formData = await submit();

		expect(formData.has('endpoint')).toBe(false);
	});

	it('still signs out when unsubscribing fails', async () => {
		const subscription = fakeSubscription(
			vi.fn<() => Promise<boolean>>().mockRejectedValue(new Error('denied'))
		);
		vi.mocked(getPushSubscription).mockResolvedValue(subscription);

		const formData = await submit();

		expect(formData.get('endpoint')).toBe(ENDPOINT);
	});
});
