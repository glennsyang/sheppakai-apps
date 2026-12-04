<script lang="ts">
	import type { DailyUpdateRun } from '#lib/daily-update.js';
	import { formatAppDateTime } from '#lib/utils/dates.js';

	// The "Prices updated" footer: when the last Daily update finished and whether it got
	// everything. Prices are from that run's closes, never live.

	let { run }: { run: DailyUpdateRun | null } = $props();
</script>

<p class="text-muted-foreground text-xs">
	{#if !run}
		Prices haven't been updated yet. The daily update runs each evening.
	{:else if run.outcome === 'failed'}
		<span class="text-destructive">Price update failed {formatAppDateTime(run.finishedAt)}.</span>
		Prices shown are from an earlier update.
	{:else}
		Prices updated {formatAppDateTime(run.finishedAt)}.
		{#if run.outcome === 'partial'}
			<span class="text-amber-600 dark:text-amber-400">
				Partial: {run.failedSeries} of the prices or USD/CAD weren't updated and will catch up next run.
			</span>
		{/if}
	{/if}
</p>
