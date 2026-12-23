<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';

	// Non-error messages are deliberately neutral, not green: the forgot-password / resend flows must
	// not confirm whether an account exists.

	interface Props {
		message: App.Superforms.Message | undefined;
	}

	let { message }: Props = $props();

	const isError = $derived(message?.type === 'error');
</script>

{#if message}
	<Alert
		variant={isError ? 'destructive' : 'default'}
		class="text-sm"
		role={isError ? undefined : 'status'}
	>
		{message.text}
	</Alert>
{/if}
