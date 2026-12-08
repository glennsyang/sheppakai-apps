<script lang="ts">
	import { enhance } from '$app/forms';
	import { Bell, CircleAlert, CircleCheck } from '@lucide/svelte';
	import { PushDevice } from '@sheppakai/shared/push-device';

	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';

	interface Props {
		/** The app's VAPID public key; `null` when push is not configured (card hidden). */
		vapidPublicKey: string | null;
		/** Endpoints of the user's devices with notifications on, from the server. */
		pushEndpoints: string[];
	}

	let { vapidPublicKey, pushEndpoints }: Props = $props();

	const device = new PushDevice({
		vapidPublicKey: () => vapidPublicKey,
		pushEndpoints: () => pushEndpoints
	});
</script>

{#if vapidPublicKey}
	<div class="overflow-hidden rounded-lg border shadow">
		<div class="space-y-4 p-6">
			<div>
				<div class="mb-4 flex items-center gap-2">
					<Bell class="h-5 w-5" />
					<h2 class="text-xl font-semibold">Notifications</h2>
				</div>
				<p class="text-muted-foreground text-sm">
					Get reminders and your morning digest as notifications on this device. Turn them on
					separately on each phone or computer.
				</p>
			</div>

			{#if device.status}
				<div
					class={device.status.type === 'success'
						? 'border-pen-fitness/35 bg-pen-fitness/12 text-pen-fitness flex items-center gap-2 rounded-md border p-3'
						: 'border-destructive/35 bg-destructive/12 text-destructive flex items-center gap-2 rounded-md border p-3'}
					role={device.status.type === 'success' ? 'status' : 'alert'}
				>
					{#if device.status.type === 'success'}
						<CircleCheck class="h-4 w-4" />
					{:else}
						<CircleAlert class="h-4 w-4" />
					{/if}
					<span class="text-sm">{device.status.text}</span>
				</div>
			{/if}

			<!-- Submitted by turnOn() once the browser has subscribed (JSON, no inputs). -->
			<form
				method="POST"
				action="?/subscribePush"
				class="hidden"
				use:device.subscribeEnhance
			></form>

			{#if device.state === 'on'}
				<p class="text-sm font-medium">Notifications are on for this device.</p>
				<div class="flex flex-wrap gap-2">
					<form method="POST" action="?/sendTestPush" use:enhance={device.sendTest}>
						<Button
							type="submit"
							disabled={device.busy !== null}
							aria-busy={device.busy === 'test'}
						>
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
					Add Synapse to your Home Screen to turn on notifications: tap Share, then "Add to Home
					Screen", and open Synapse from there.
				</p>
			{:else if device.state === 'blocked'}
				<p class="text-muted-foreground text-sm">
					Notifications are blocked for Synapse on this device. Allow them in your browser or system
					settings, then reload this page.
				</p>
			{:else if device.state === 'unsupported'}
				<p class="text-muted-foreground text-sm">This browser doesn't support notifications.</p>
			{/if}
		</div>
	</div>
{/if}
