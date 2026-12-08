<script lang="ts">
	import { enhance } from '$app/forms';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import {
		currentPushSupport,
		getPushSubscription,
		PushPermissionDeniedError,
		subscribeThisDevice
	} from '@sheppakai/shared/push-client';
	import { pushSubscriptionSchema } from '@sheppakai/shared/push-schemas';
	import { defaults, superForm } from 'sveltekit-superforms';
	import { zod4Client } from 'sveltekit-superforms/adapters';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';

	interface Props {
		/** The app's VAPID public key (the page hides this section when push is off). */
		vapidPublicKey: string;
		/** Endpoints of the user's devices with notifications on, from the server. */
		pushEndpoints: string[];
		/** Set when the server couldn't list the user's devices. */
		loadError?: string;
	}

	let { vapidPublicKey, pushEndpoints, loadError }: Props = $props();

	/**
	 * `loading` until the browser check runs, so the server render doesn't flash a state.
	 * `blocked`: the user denied the permission prompt; only browser settings can undo it.
	 */
	type DeviceState = 'loading' | 'unsupported' | 'needs-home-screen' | 'blocked' | 'off' | 'on';

	let browserEndpoint = $state<string | null>(null);
	let support = $state<'loading' | 'unsupported' | 'needs-home-screen' | 'blocked' | 'ready'>(
		'loading'
	);
	let busy = $state<'subscribe' | 'unsubscribe' | 'test' | null>(null);
	let status = $state<{ type: 'success' | 'error'; text: string } | null>(null);

	// Hidden superForm: turnOn() fills it with the browser's subscription and submits it, as
	// JSON, to `?/subscribePush`. No visible inputs, so the user never types into it.
	const subscribeValidators = zod4Client(pushSubscriptionSchema);
	const {
		form: subscribeForm,
		enhance: subscribeEnhance,
		submit: submitSubscription
	} = superForm(defaults({ endpoint: '', p256dh: '', auth: '' }, subscribeValidators), {
		id: 'push-subscribe',
		dataType: 'json',
		validators: subscribeValidators,
		resetForm: false,
		onUpdate: ({ form }) => {
			// Read form.message, not $message: the store is only repopulated after onUpdate.
			if (form.message) {
				status = {
					type: form.message.type === 'success' ? 'success' : 'error',
					text: form.message.text
				};
			}
			if (form.valid && form.message?.type === 'success') browserEndpoint = form.data.endpoint;
			busy = null;
		},
		onError: () => {
			status = { type: 'error', text: 'Could not turn on notifications. Please try again.' };
			busy = null;
		}
	});

	// On only when this browser has a subscription the server also has: after the row was
	// removed elsewhere, the device shows off and "Turn on" re-registers it.
	const deviceState: DeviceState = $derived(
		support !== 'ready'
			? support
			: browserEndpoint && pushEndpoints.includes(browserEndpoint)
				? 'on'
				: 'off'
	);

	async function readDevice() {
		const detected = currentPushSupport();
		if (detected !== 'supported') {
			support = detected;
			return;
		}
		if (Notification.permission === 'denied') {
			support = 'blocked';
			return;
		}
		try {
			browserEndpoint = (await getPushSubscription())?.endpoint ?? null;
		} catch {
			browserEndpoint = null;
		}
		support = 'ready';
	}

	// Browser-only: the Push API and Notification permission don't exist during SSR.
	$effect(() => {
		void readDevice();
	});

	async function turnOn() {
		busy = 'subscribe';
		status = null;
		try {
			$subscribeForm = await subscribeThisDevice(vapidPublicKey);
		} catch (err) {
			busy = null;
			if (err instanceof PushPermissionDeniedError) {
				support = 'blocked';
				status = { type: 'error', text: err.message };
			} else {
				status = {
					type: 'error',
					text: 'Could not turn on notifications on this device. Please try again.'
				};
			}
			return;
		}
		submitSubscription();
	}

	function report(
		result: Parameters<typeof actionMessage>[0],
		fallbacks: { success: string; error: string }
	) {
		status = actionMessage(result, fallbacks);
	}
</script>

<section
	class="bg-card grid gap-x-8 gap-y-4 rounded-xl border p-4 shadow-sm sm:p-6 lg:grid-cols-[16rem_minmax(0,1fr)]"
	aria-labelledby="notifications-heading"
>
	<div>
		<h2 id="notifications-heading" class="text-base font-semibold tracking-tight">Notifications</h2>
		<p class="text-muted-foreground mt-1 text-sm">
			Get an alert when a category nears or goes over its budget. Turn them on separately on each
			phone or computer.
		</p>
	</div>

	<div class="flex max-w-lg flex-col items-start gap-3">
		{#if loadError}
			<FormMessage type="error" text={loadError} />
		{/if}
		{#if status}
			<FormMessage type={status.type} text={status.text} />
		{/if}

		<!-- Submitted by turnOn() once the browser has subscribed (JSON, no inputs). -->
		<form method="POST" action="?/subscribePush" class="hidden" use:subscribeEnhance></form>

		{#if deviceState === 'loading'}
			<Spinner aria-label="Checking this device" />
		{:else if deviceState === 'on'}
			<p class="text-sm font-medium">Notifications are on for this device.</p>
			<div class="flex flex-wrap gap-2">
				<form
					method="POST"
					action="?/sendTestPush"
					use:enhance={() => {
						busy = 'test';
						status = null;
						return async ({ result, update }) => {
							report(result, {
								success: 'Test notification sent.',
								error: 'Could not send a test notification. Please try again.'
							});
							await update({ navigate: false });
							busy = null;
						};
					}}
				>
					<Button type="submit" disabled={busy !== null} aria-busy={busy === 'test'}>
						{#if busy === 'test'}<Spinner aria-hidden="true" />{/if}
						Send a test notification
					</Button>
				</form>
				<form
					method="POST"
					action="?/unsubscribePush"
					use:enhance={() => {
						busy = 'unsubscribe';
						status = null;
						return async ({ result, update }) => {
							report(result, {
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
								browserEndpoint = null;
							}
							await update({ navigate: false });
							busy = null;
						};
					}}
				>
					<input type="hidden" name="endpoint" value={browserEndpoint ?? ''} />
					<Button
						type="submit"
						variant="outline"
						disabled={busy !== null}
						aria-busy={busy === 'unsubscribe'}
					>
						{#if busy === 'unsubscribe'}<Spinner aria-hidden="true" />{/if}
						Turn off notifications on this device
					</Button>
				</form>
			</div>
		{:else if deviceState === 'off'}
			<Button
				type="button"
				disabled={busy !== null}
				aria-busy={busy === 'subscribe'}
				onclick={turnOn}
			>
				{#if busy === 'subscribe'}
					<Spinner aria-hidden="true" />
					Turning on…
				{:else}
					Turn on notifications on this device
				{/if}
			</Button>
		{:else if deviceState === 'needs-home-screen'}
			<p class="text-muted-foreground text-sm">
				Add Budget to your Home Screen to turn on notifications: tap Share, then "Add to Home
				Screen", and open Budget from there.
			</p>
		{:else if deviceState === 'blocked'}
			<p class="text-muted-foreground text-sm">
				Notifications are blocked for Budget on this device. Allow them in your browser or system
				settings, then reload this page.
			</p>
		{:else if deviceState === 'unsupported'}
			<p class="text-muted-foreground text-sm">This browser doesn't support notifications.</p>
		{/if}
	</div>
</section>
