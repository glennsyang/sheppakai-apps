<script lang="ts">
	import { enhance } from '$app/forms';
	import { PushDevice } from '@sheppakai/shared/push-device';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import SettingsSection from '#lib/components/SettingsSection.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';

	interface Props {
		vapidPublicKey: string;
		pushEndpoints: string[];
		loadError?: string;
	}

	let { vapidPublicKey, pushEndpoints, loadError }: Props = $props();

	const device = new PushDevice({
		vapidPublicKey: () => vapidPublicKey,
		pushEndpoints: () => pushEndpoints
	});
</script>

<SettingsSection
	id="notifications-heading"
	title="Notifications"
	description="Get an alert when a category nears or goes over its budget. Turn them on separately on each phone or computer."
>
	<div class="flex flex-col items-start gap-3">
		{#if loadError}
			<FormMessage type="error" text={loadError} />
		{/if}
		{#if device.status}
			<FormMessage type={device.status.type} text={device.status.text} />
		{/if}

		<form method="POST" action="?/subscribePush" class="hidden" use:device.subscribeEnhance></form>

		{#if device.state === 'loading'}
			<Spinner aria-label="Checking this device" />
		{:else if device.state === 'on'}
			<p class="text-sm font-medium">Notifications are on for this device.</p>
			<div class="flex flex-wrap gap-2">
				<form method="POST" action="?/sendTestPush" {@attach enhance(device.sendTest)}>
					<Button type="submit" disabled={device.busy !== null} aria-busy={device.busy === 'test'}>
						{#if device.busy === 'test'}<Spinner aria-hidden="true" />{/if}
						Send a test notification
					</Button>
				</form>
				<form method="POST" action="?/unsubscribePush" {@attach enhance(device.turnOff)}>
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
</SettingsSection>
