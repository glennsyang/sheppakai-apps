<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';

	import { type AiAnalysis, STANCE_LABELS } from '#lib/ai-analysis.js';
	import AiAnalysisDetails from '#lib/components/AiAnalysisDetails.svelte';
	import * as Table from '#lib/components/ui/table/index.js';
	import { formatMoney } from '#lib/decimal.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	// The close and Target price are those the AI analysis used, in that day's share terms: unlike
	// the rest of the page, a later Split doesn't change them.

	let { analyses, currency }: { analyses: AiAnalysis[]; currency: string } = $props();

	let openIds = $state<string[]>([]);

	function toggle(id: string) {
		openIds = openIds.includes(id) ? openIds.filter((o) => o !== id) : [...openIds, id];
	}
</script>

{#snippet price(value: string | null)}
	{#if value === null}
		<span class="text-muted-foreground">—</span>
	{:else}
		{formatMoney(value)}
		<span class="text-muted-foreground text-xs">{currency}</span>
	{/if}
{/snippet}

<div class="border-border border-b">
	<Table.Root>
		<Table.Header>
			<Table.Row>
				<Table.Head>Date</Table.Head>
				<Table.Head>Stance</Table.Head>
				<Table.Head>Confidence</Table.Head>
				<Table.Head class="text-right">Close then</Table.Head>
				<Table.Head class="text-right">Target price then</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each analyses as analysis (analysis.id)}
				{const open = $derived(openIds.includes(analysis.id))}
				<Table.Row>
					<Table.Cell>
						<button
							type="button"
							class="focus-visible:ring-ring/50 flex items-center gap-1 outline-none hover:underline focus-visible:ring-[3px]"
							aria-expanded={open}
							aria-controls={open ? `ai-analysis-${analysis.id}` : undefined}
							onclick={() => toggle(analysis.id)}
						>
							<ChevronRightIcon
								class={['size-4 transition-transform', open && 'rotate-90']}
								aria-hidden="true"
							/>
							{formatLocalTimestamp(analysis.day)}
						</button>
					</Table.Cell>
					<Table.Cell class="font-medium">{STANCE_LABELS[analysis.stance]}</Table.Cell>
					<Table.Cell class="capitalize">{analysis.confidence}</Table.Cell>
					<Table.Cell class="text-right tabular-nums">{@render price(analysis.close)}</Table.Cell>
					<Table.Cell class="text-right tabular-nums">
						{@render price(analysis.targetPrice)}
					</Table.Cell>
				</Table.Row>
				{#if open}
					<Table.Row id="ai-analysis-{analysis.id}">
						<Table.Cell colspan={5} class="whitespace-normal">
							<div class="max-w-prose py-2 pl-5">
								<AiAnalysisDetails {analysis} />
							</div>
						</Table.Cell>
					</Table.Row>
				{/if}
			{/each}
		</Table.Body>
	</Table.Root>
</div>
