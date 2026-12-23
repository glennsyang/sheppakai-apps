<script lang="ts">
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';

	interface Props {
		cards?: number;
		class?: string;
		linesPerCard?: number;
		lineClass?: string;
		label?: string;
	}

	let {
		cards = 2,
		class: className = 'flex flex-col gap-6',
		linesPerCard = 2,
		lineClass = 'h-4',
		label = 'Loading'
	}: Props = $props();
</script>

<div class={className} role="status">
	<span class="sr-only">{label}</span>

	{#each Array.from({ length: cards }) as _card, cardIndex (cardIndex)}
		<div class="bg-card overflow-hidden rounded-xl border shadow-sm">
			<div class="space-y-3 p-5">
				<Skeleton class="h-4 w-32" />
				{#each Array.from({ length: linesPerCard }) as _line, lineIndex (lineIndex)}
					<Skeleton class="{lineClass} w-full" />
				{/each}
			</div>
		</div>
	{/each}
</div>
