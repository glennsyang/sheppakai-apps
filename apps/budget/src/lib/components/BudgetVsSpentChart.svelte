<script lang="ts">
	import TrendingDownIcon from '@lucide/svelte/icons/trending-down';
	import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
	import { scaleUtc } from 'd3-scale';
	import { curveMonotoneX } from 'd3-shape';
	import { LineChart, Spline } from 'layerchart';
	import type { Snippet } from 'svelte';

	import InfoTooltip from '#lib/components/InfoTooltip.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Chart from '#lib/components/ui/chart/index.js';
	import type { ChartData } from '#lib/types.js';
	import { formatCurrency, formatCurrencyRounded } from '#lib/utils.js';
	import { type AverageComparison, budgetVsSpentStats } from '#lib/utils/budgetVsSpent.js';

	interface Props {
		title: string;
		description: string;
		chartData: ChartData[];
		/** `YYYY-MM`: this month and later ones are not finished, so the footer leaves them out. */
		currentMonthKey: string;
		compareTo: AverageComparison;
		/** Shown before "avg spend", e.g. "Last 6 months". */
		averageLabel: string;
		/** Controls beside the title, such as a range picker. */
		actions?: Snippet;
	}

	let { title, description, chartData, currentMonthKey, compareTo, averageLabel, actions }: Props =
		$props();

	const chartConfig = {
		actual: { label: 'Spent', color: 'var(--foreground)' },
		planned: { label: 'Budgeted', color: 'var(--muted-foreground)' }
	} satisfies Chart.ChartConfig;

	function formatMonthShortUtc(date: Date) {
		return date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
	}

	function formatMonthLongUtc(date: Date) {
		return date.toLocaleDateString('en-US', {
			month: 'long',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}

	const stats = $derived(budgetVsSpentStats(chartData, currentMonthKey, compareTo));
	const monthRange = $derived.by(() => {
		if (chartData.length === 0) return '';
		const firstMonth = formatMonthLongUtc(chartData[0].date);
		const lastMonth = formatMonthLongUtc(chartData[chartData.length - 1].date);
		return `${firstMonth} - ${lastMonth}`;
	});
	const averageToneClass = $derived(
		stats.averageTone === 'under'
			? 'text-positive'
			: stats.averageTone === 'over'
				? 'text-destructive'
				: 'text-muted-foreground'
	);
</script>

<Card.Root class="gap-4">
	<Card.Header class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
		<div class="grid gap-1">
			<Card.Title class="text-base tracking-tight">{title}</Card.Title>
			<Card.Description>{description}</Card.Description>
		</div>
		{@render actions?.()}
	</Card.Header>
	<Card.Content>
		{#if chartData.length === 0}
			<p class="text-muted-foreground bg-muted/50 rounded-lg px-4 py-8 text-center text-sm">
				No months to show yet.
			</p>
		{:else}
			<Chart.Container config={chartConfig} class="aspect-auto h-64 w-full sm:h-72">
				<LineChart
					data={chartData}
					x="date"
					xScale={scaleUtc()}
					seriesLayout="overlap"
					series={[
						{
							key: 'actual',
							label: chartConfig.actual.label,
							color: chartConfig.actual.color
						},
						{
							key: 'planned',
							label: chartConfig.planned.label,
							color: chartConfig.planned.color
						}
					]}
					props={{
						xAxis: {
							ticks: chartData.length,
							format: (v: Date) => formatMonthShortUtc(v)
						},
						yAxis: {
							format: (v: number) => formatCurrencyRounded(v)
						}
					}}
				>
					{#snippet marks()}
						<!-- Spent is a solid ink line; budgeted is a dotted muted line (Neutral Ink Rule). -->
						<Spline
							seriesKey="actual"
							curve={curveMonotoneX}
							motion="tween"
							class="stroke-foreground stroke-[2px]"
						/>
						<Spline
							seriesKey="planned"
							curve={curveMonotoneX}
							motion="tween"
							class="stroke-muted-foreground stroke-[1.5px] [stroke-dasharray:1_4] [stroke-linecap:round]"
						/>
					{/snippet}
					{#snippet tooltip()}
						<Chart.Tooltip labelFormatter={(v: Date) => formatMonthLongUtc(v)} indicator="dot" />
					{/snippet}
				</LineChart>
			</Chart.Container>
			<ul class="text-muted-foreground mt-3 flex items-center justify-center gap-5 text-xs">
				<li class="flex items-center gap-2">
					<span class="bg-foreground h-0.5 w-4 rounded-full" aria-hidden="true"></span>Spent
				</li>
				<li class="flex items-center gap-2">
					<span class="border-muted-foreground/70 w-4 border-t-2 border-dotted" aria-hidden="true"
					></span>Budgeted
				</li>
			</ul>
		{/if}
	</Card.Content>
	<Card.Footer>
		<div class="flex w-full items-start gap-2 text-xs">
			<div class="grid gap-1.5">
				{#if stats.trend}
					{const trend = $derived(stats.trend)}
					<div
						class={[
							'flex items-center gap-1.5 leading-none font-medium tabular-nums',
							trend.direction === 'up' ? 'text-destructive' : 'text-positive'
						]}
					>
						{trend.direction === 'up' ? 'Up' : 'Down'}
						{Math.round(trend.percent)}% in {formatMonthShortUtc(trend.month)} (vs {formatMonthShortUtc(
							trend.previousMonth
						)})
						{#if trend.direction === 'up'}
							<TrendingUpIcon class="size-4" />
						{:else}
							<TrendingDownIcon class="size-4" />
						{/if}
					</div>
				{/if}
				{#if monthRange}
					<div class="text-muted-foreground flex items-center gap-2 leading-none">
						{monthRange}
					</div>
				{/if}
				{#if stats.averageSpent !== null}
					<div class={['flex items-center gap-1.5 leading-none tabular-nums', averageToneClass]}>
						{averageLabel} avg spend: {formatCurrency(stats.averageSpent)}
						<InfoTooltip
							size="sm"
							text="Average spent across finished months with expenses in the range. The current month isn't finished, so it doesn't count."
						/>
					</div>
				{/if}
			</div>
		</div>
	</Card.Footer>
</Card.Root>
