<script lang="ts">
	import { mode } from 'mode-watcher';
	import { Toaster as Sonner, type ToasterProps as SonnerProps } from 'svelte-sonner';

	import Icon from '#lib/components/Icon.svelte';

	let { ...restProps }: SonnerProps = $props();
</script>

<Sonner
	theme={mode.current}
	class="toaster group"
	style="--normal-bg: var(--color-popover); --normal-text: var(--color-popover-foreground); --normal-border: var(--color-border);"
	{...restProps}
>
	{#snippet loadingIcon()}
		<Icon name="loader" size={16} class="animate-spin" />
	{/snippet}
	{#snippet successIcon()}
		<Icon name="success" size={16} />
	{/snippet}
	{#snippet errorIcon()}
		<Icon name="error" size={16} />
	{/snippet}
	{#snippet infoIcon()}
		<Icon name="info" size={16} />
	{/snippet}
	{#snippet warningIcon()}
		<Icon name="warning" size={16} />
	{/snippet}
</Sonner>
