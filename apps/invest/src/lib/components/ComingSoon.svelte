<script lang="ts">
	import PageShell from '#lib/components/PageShell.svelte';

	interface Props {
		title: string;
		/** One line on what the page will hold. */
		description: string;
	}

	let { title, description }: Props = $props();
</script>

<svelte:head>
	<title>{title} · Sheppakai Invest</title>
</svelte:head>

<PageShell {title}>
	<div
		class="text-muted-foreground flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed p-8 text-center text-sm"
	>
		<p class="text-foreground font-medium">Nothing here yet</p>
		<p class="mt-1 max-w-sm">{description}</p>
	</div>
</PageShell>
