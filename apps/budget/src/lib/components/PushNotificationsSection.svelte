<script lang="ts">
	import { enhance } from '$app/forms';
	import { PushDevice } from '@sheppakai/shared/push-device';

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

	const device = new PushDevice({
		vapidPublicKey: () => vapidPublicKey,
		pushEndpoints: () => pushEndpoints
	});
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
		{#if device.status}
			<FormMessage type={device.status.type} text={device.status.text} />
		{/if}

		<!-- Submitted by turnOn() once the browser has subscribed (JSON, no inputs). -->
		<form method="POST" action="?/subscribePush" class="hidden" use:device.subscribeEnhance></form>

		{#if device.state === 'loading'}
			<Spinner aria-label="Checking this device" />
		{:else if device.state === 'on'}
			<p class="text-sm font-medium">Notifications are on for this device.</p>
			<div class="flex flex-wrap gap-2">
				<form method="POST" action="?/sendTestPush" use:enhance={device.sendTest}>
					<Button type="submit" disabled={device.busy !== null} aria-busy={device.busy === 'test'}>
						{#if device.busy === 'test'}<Spinner aria-hidden="true" />{/if}
						Send a test notification
					</Button>
				</form>
				<form method="POST" action="?/unsubscribePush" use:enhance={device.turnOff}>
					<input type="hidden" name="endpoint" value={device.browserEndpoint ?? ''} />
					<Button
						type="submit"
						variant="outline"
						disabled={device.busy !== null}
						aria-busy={device.busy === 'unsubscribe'}
					>
						{#if device.busy === 'unsubscribe'}<Spinner aria-hidden="true" />{/if}
						Turn off notifications on this device
					</Button>
				</form>
			</div>
		{:else if device.state === 'off'}
			<Button
				type="button"
				disabled={device.busy !== null}
				aria-busy={device.busy === 'subscribe'}
				onclick={device.turnOn}
			>
				{#if device.busy === 'subscribe'}
					<Spinner aria-hidden="true" />
					Turning on…
				{:else}
					Turn on notifications on this device
				{/if}
			</Button>
		{:else if device.state === 'needs-home-screen'}
			<p class="text-muted-foreground text-sm">
				Add Budget to your Home Screen to turn on notifications: tap Share, then "Add to Home
				Screen", and open Budget from there.
			</p>
		{:else if device.state === 'blocked'}
			<p class="text-muted-foreground text-sm">
				Notifications are blocked for Budget on this device. Allow them in your browser or system
				settings, then reload this page.
			</p>
		{:else if device.state === 'unsupported'}
			<p class="text-muted-foreground text-sm">This browser doesn't support notifications.</p>
		{/if}
	</div>
</section>
