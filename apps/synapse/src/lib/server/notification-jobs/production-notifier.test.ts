import type { PushNotification, PushSendResult } from '@sheppakai/shared/web-push';
import { describe, expect, it, vi } from 'vitest';

import { createProductionNotifier } from './production-notifier';

function setup(result: PushSendResult) {
	const sendToUser = vi.fn<(userId: string, n: PushNotification) => Promise<PushSendResult>>(
		async () => result
	);
	const send = vi.fn<() => Promise<void>>(async () => {});
	const notifier = createProductionNotifier({ mailer: { send }, pushSender: { sendToUser } });
	return { notifier, sendToUser, send };
}

const message = { title: 'Workout Reminder', body: 'Time to move.', url: '/fitness' };

describe('production notifier', () => {
	it("pushes to the recipient's devices with high urgency", async () => {
		const { notifier, sendToUser } = setup({ delivered: 2, removed: 0, failed: 0 });

		expect(await notifier.push({ id: 'user-1' }, message)).toBe(true);
		expect(sendToUser).toHaveBeenCalledWith('user-1', {
			title: 'Workout Reminder',
			body: 'Time to move.',
			url: '/fitness',
			urgency: 'high'
		});
	});

	it('reports false when the push reached no device', async () => {
		const { notifier } = setup({ delivered: 0, removed: 1, failed: 1 });

		expect(await notifier.push({ id: 'user-1' }, message)).toBe(false);
	});

	it('sends email through the mailer', async () => {
		const { notifier, send } = setup({ delivered: 0, removed: 0, failed: 0 });
		const email = { to: 'a@example.com', name: 'A', subject: 'S', html: '<p/>', label: 'l' };

		await notifier.email(email);

		expect(send).toHaveBeenCalledWith(email);
	});
});
