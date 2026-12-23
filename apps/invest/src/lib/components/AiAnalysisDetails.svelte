<script lang="ts">
	import type { AiAnalysisResult } from '#lib/ai-analysis.js';

	// The full text of an AI analysis. Its Stance, confidence and prices are left to the caller.

	let { analysis }: { analysis: AiAnalysisResult } = $props();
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

<div class="space-y-4">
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
