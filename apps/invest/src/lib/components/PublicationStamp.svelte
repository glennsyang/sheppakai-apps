<script lang="ts">
	import type { Publication } from '#lib/daily-update.js';
	import { formatAppDateTime } from '#lib/utils/dates.js';

	// The band's publication stamp, set like a timetable's "in effect" line: when the last Daily
	// update finished and the date of the closes it published. Prices are never live.

	let { publication, class: className }: { publication: Publication | null; class?: string } =
		$props();

	const closesOf = (date: string) =>
		new Date(`${date}T00:00:00Z`).toLocaleDateString('en-CA', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
</script>

<p class={['label-caps text-band-muted [font-stretch:85%]', className]}>
	{#if !publication}
		Prices not published yet · the Daily update runs each evening
	{:else}
		{#if publication.outcome === 'failed'}
			<span class="text-band-foreground">
				Update failed {formatAppDateTime(publication.finishedAt)}
			</span>
		{:else}
			<span class="whitespace-nowrap">
				Published
				<span class="text-band-foreground">{formatAppDateTime(publication.finishedAt)}</span>
			</span>
			{#if publication.outcome === 'partial'}
				<span
					class="text-band-foreground"
					title="{publication.failedSeries} of the prices or USD/CAD weren't updated; they catch up next run."
				>
					(partial: {publication.failedSeries} missed)
				</span>
			{/if}
		{/if}
		{#if publication.closesOf}
			·
			<span class="whitespace-nowrap">
				closes of <span class="text-band-foreground">{closesOf(publication.closesOf)}</span>
			</span>
		{/if}
	{/if}
</p>
