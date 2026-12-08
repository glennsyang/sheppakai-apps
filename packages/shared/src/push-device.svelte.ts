// The Profile page's Push Notifications section (ADR 0001), minus its markup: this device's
// state, and the turn on / send a test / turn off flow. Each app renders it in its own style.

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
	/** The app's VAPID public key; `null` when push is not configured (nothing to read). */
	vapidPublicKey: () => string | null;
	/** Endpoints of the user's devices with notifications on, from the server. */
	pushEndpoints: () => readonly string[];
}

/**
 * Create it once while the component initialises (it holds a superForm and an `$effect`).
 *
 * The section wires it up with:
 * - `<form method="POST" action="?/subscribePush" class="hidden" use:device.subscribeEnhance>`
 *   (no inputs: `turnOn()` fills it with the browser's subscription and submits it as JSON);
 * - `<form method="POST" action="?/sendTestPush" use:enhance={device.sendTest}>`;
 * - `<form method="POST" action="?/unsubscribePush" use:enhance={device.turnOff}>` with a hidden
 *   `endpoint` input set to `device.browserEndpoint`.
 */
export class PushDevice {
	#support = $state<PushDeviceSupport>('loading');
	#options: PushDeviceOptions;
	#subscribeForm;
	#submitSubscription;

	/** This browser's push subscription endpoint, or `null`. */
	browserEndpoint = $state<string | null>(null);
	/** The action in flight; the section disables its buttons while one runs. */
	busy = $state<'subscribe' | 'unsubscribe' | 'test' | null>(null);
	/** The outcome of the last action, for the section's message. */
	status = $state<App.Superforms.Message | null>(null);

	/** What the section shows for this device. */
	get state(): PushDeviceState {
		return pushDeviceState(this.#support, this.browserEndpoint, this.#options.pushEndpoints());
	}

	/** `use:` this on the hidden `?/subscribePush` form. */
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
					// Read form.message, not $message: the store is only repopulated after onUpdate.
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

		// Browser-only: the Push API and Notification permission don't exist during SSR.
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

	/** "Turn on notifications on this device": run it from the tap (permission prompt). */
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

	/** `use:enhance` callback for the `?/sendTestPush` form. */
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

	/** `use:enhance` callback for the `?/unsubscribePush` form. */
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
					// The server row is gone either way; nothing more to do.
				}
				this.browserEndpoint = null;
			}
			await update({ navigate: false });
			this.busy = null;
		};
	};
}
