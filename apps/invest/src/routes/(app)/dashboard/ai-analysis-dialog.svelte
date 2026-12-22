<script lang="ts" module>
	import type { AiAnalysis } from '#lib/ai-analysis.js';

	/** One press of Analyze: still running while both `analysis` and `error` are null. */
	export type AnalyzeRun = { ticker: string; analysis: AiAnalysis | null; error: string | null };
</script>

<script lang="ts">
	import { STANCE_LABELS } from '#lib/ai-analysis.js';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	let { open = $bindable(), run }: { open: boolean; run: AnalyzeRun | null } = $props();

	let analysis = $derived(run?.analysis ?? null);
</script>

{#snippet list(title: string, items: string[])}
	<section class="space-y-1.5">
		<h3 class="label-caps text-muted-foreground">{title}</h3>
		<ul class="list-disc space-y-1 pl-5">
			{#each items as item, i (i)}
				<li>{item}</li>
			{/each}
		</ul>
	</section>
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-xl">
		<Dialog.Header>
			<Dialog.Title>AI analysis{run ? ` of ${run.ticker}` : ''}</Dialog.Title>
			<Dialog.Description>
				AI analysis, not advice{analysis ? ` · ${formatLocalTimestamp(analysis.day)}` : ''}
			</Dialog.Description>
		</Dialog.Header>

		<div aria-live="polite" class="text-sm">
			{#if analysis}
				<div class="space-y-4">
					<p>
						<span class="text-lg leading-tight font-bold [font-stretch:80%]">
							{STANCE_LABELS[analysis.stance]}
						</span>
						<span class="text-muted-foreground ml-1">{analysis.confidence} confidence</span>
					</p>
					<p>{analysis.summary}</p>
					{@render list('Reasons for', analysis.reasonsFor)}
					{@render list('Reasons against', analysis.reasonsAgainst)}
					<section class="space-y-1.5">
						<h3 class="label-caps text-muted-foreground">Target price</h3>
						<p>{analysis.targetPriceView}</p>
					</section>
					{@render list('What would change this', analysis.whatWouldChangeThis)}
					<section class="space-y-1.5">
						<h3 class="label-caps text-muted-foreground">Sources</h3>
						<ul class="space-y-1">
							{#if analysis.sources.length === 0}
								<li>None cited, so check the claims yourself.</li>
							{/if}
							{#each analysis.sources as source, i (i)}
								<li>
									<a
										class="break-words underline underline-offset-4"
										href={source.url}
										target="_blank"
										rel="noopener noreferrer"
									>
										{source.title}
									</a>
								</li>
							{/each}
						</ul>
					</section>
				</div>
			{:else if run?.error}
				<FormMessage type="error" text={run.error} />
			{:else}
				<div class="text-muted-foreground flex items-center justify-center gap-2 py-10">
					<Spinner />
					Analyzing…
				</div>
			{/if}
		</div>
	</Dialog.Content>
</Dialog.Root>
