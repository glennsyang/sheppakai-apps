import type { SubmitFunction } from '$app/forms';
import { defaults, superForm } from 'sveltekit-superforms';
import { zod4Client } from 'sveltekit-superforms/adapters';

import { actionMessage } from './action-message';
import {
	currentPushSupport,
	getPushSubscription,
	PushPermissionDeniedError,
	pushDeviceState,
	subscribeThisDevice,
	type PushDeviceState,
	type PushDeviceSupport
} from './push-client';
import { pushSubscriptionSchema } from './push-schemas';

interface PushDeviceOptions {
	vapidPublicKey: () => string | null;
	pushEndpoints: () => readonly string[];
}

/**
 * Create once during component initialisation (it holds a superForm and an `$effect`). The section
 * must render:
 * - `<form method="POST" action="?/subscribePush" class="hidden" use:device.subscribeEnhance>` (no inputs);
 * - `<form method="POST" action="?/sendTestPush" {@attach enhance(device.sendTest)}>`;
 * - `<form method="POST" action="?/unsubscribePush" {@attach enhance(device.turnOff)}>`
 *   with a hidden `endpoint` input set to `device.browserEndpoint`.
 */
export class PushDevice {
	#support = $state<PushDeviceSupport>('loading');
	#options: PushDeviceOptions;
	#subscribeForm;
	#submitSubscription;

	browserEndpoint = $state<string | null>(null);
	busy = $state<'subscribe' | 'unsubscribe' | 'test' | null>(null);
	status = $state<App.Superforms.Message | null>(null);

	get state(): PushDeviceState {
		return pushDeviceState(this.#support, this.browserEndpoint, this.#options.pushEndpoints());
	}

	readonly subscribeEnhance;

	constructor(options: PushDeviceOptions) {
		this.#options = options;

		const validators = zod4Client(pushSubscriptionSchema);
		const { form, enhance, submit } = superForm(
			defaults({ endpoint: '', p256dh: '', auth: '' }, validators),
			{
				id: 'push-subscribe',
				dataType: 'json',
				validators,
				resetForm: false,
				onUpdate: ({ form }) => {
					// `$message` is still cleared at this point; read form.message.
					if (form.message) this.status = form.message;
					if (form.valid && form.message?.type === 'success') {
						this.browserEndpoint = form.data.endpoint;
					}
					this.busy = null;
				},
				onError: () => {
					this.status = {
						type: 'error',
						text: 'Could not turn on notifications. Please try again.'
					};
					this.busy = null;
				}
			}
		);
		this.#subscribeForm = form;
		this.#submitSubscription = submit;
		this.subscribeEnhance = enhance;

		// The Push API doesn't exist during SSR.
		$effect(() => {
			if (this.#options.vapidPublicKey()) void this.#readDevice();
		});
	}

	async #readDevice() {
		const detected = currentPushSupport();
		if (detected !== 'supported') {
			this.#support = detected;
			return;
		}
		if (Notification.permission === 'denied') {
			this.#support = 'blocked';
			return;
		}
		try {
			this.browserEndpoint = (await getPushSubscription())?.endpoint ?? null;
		} catch {
			this.browserEndpoint = null;
		}
		this.#support = 'ready';
	}

	/** Must run from a tap (permission prompt). */
	turnOn = async () => {
		const vapidPublicKey = this.#options.vapidPublicKey();
		if (!vapidPublicKey) return;
		this.busy = 'subscribe';
		this.status = null;
		try {
			this.#subscribeForm.set(await subscribeThisDevice(vapidPublicKey));
		} catch (err) {
			this.busy = null;
			if (err instanceof PushPermissionDeniedError) {
				this.#support = 'blocked';
				this.status = { type: 'error', text: err.message };
			} else {
				this.status = {
					type: 'error',
					text: 'Could not turn on notifications on this device. Please try again.'
				};
			}
			return;
		}
		this.#submitSubscription();
	};

	sendTest: SubmitFunction = () => {
		this.busy = 'test';
		this.status = null;
		return async ({ result, update }) => {
			this.status = actionMessage(result, {
				success: 'Test notification sent.',
				error: 'Could not send a test notification. Please try again.'
			});
			await update({ navigate: false });
			this.busy = null;
		};
	};

	turnOff: SubmitFunction = () => {
		this.busy = 'unsubscribe';
		this.status = null;
		return async ({ result, update }) => {
			this.status = actionMessage(result, {
				success: 'Notifications are off for this device.',
				error: 'Could not turn off notifications. Please try again.'
			});
			if (result.type === 'success') {
				// Drop the browser's subscription too, so nothing is left to deliver to.
				try {
					await (await getPushSubscription())?.unsubscribe();
				} catch {
					// The server row is gone either way.
				}
				this.browserEndpoint = null;
			}
			await update({ navigate: false });
			this.busy = null;
		};
	};
}
