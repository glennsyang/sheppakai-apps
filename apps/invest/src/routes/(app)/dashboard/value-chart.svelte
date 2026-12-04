<script lang="ts">
	import { scaleUtc } from 'd3-scale';
	import { curveLinear } from 'd3-shape';
	import { LineChart, Spline } from 'layerchart';

	import * as Card from '#lib/components/ui/card/index.js';
	import * as Chart from '#lib/components/ui/chart/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import {
		CHART_RANGES,
		type ChartRange,
		isWeeklyRange,
		pointsForRange,
		type ValueHistory
	} from '#lib/value-chart.js';

	// The Portfolio value chart (#456, #472): CAD Value and Cost over the chosen range; the gap
	// between them is the unrealized gain.

	let { history, today }: { history: ValueHistory; today: string } = $props();

	let range = $state<ChartRange>('1Y');

	const chartConfig = {
		value: { label: 'Value', color: 'var(--chart-1)' },
		cost: { label: 'Cost', color: 'var(--muted-foreground)' }
	} satisfies Chart.ChartConfig;

	const points = $derived(pointsForRange(history, range, today));
	const data = $derived(
		points.map((p) => ({
			date: new Date(`${p.date}T00:00:00Z`),
			value: p.value,
			cost: p.cost
		}))
	);
	const longRange = $derived(isWeeklyRange(range));
	// Some Holding had no price yet on part of this range, so Value reads low there.
	const partial = $derived(data.length >= 2 && points.some((p) => p.partial));
	const earlierHistory = $derived(range === 'All' && history.earlierHistoryNotCharted);

	const cad = new Intl.NumberFormat('en-CA', {
		style: 'currency',
		currency: 'CAD',
		currencyDisplay: 'narrowSymbol',
		notation: 'compact',
		maximumFractionDigits: 1
	});
	const formatDate = (date: Date, options: Intl.DateTimeFormatOptions) =>
		date.toLocaleDateString('en-CA', { ...options, timeZone: 'UTC' });
</script>

<Card.Root class="gap-4">
	<Card.Header class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
		<div class="grid gap-1">
			<Card.Title class="text-base tracking-tight">Portfolio value (CAD)</Card.Title>
			<Card.Description>
				Value against Cost, {longRange ? 'weekly' : 'daily'}
			</Card.Description>
		</div>
		<Tabs.Root bind:value={() => range, (v) => (range = v as ChartRange)}>
			<Tabs.List class="h-9" aria-label="Chart range">
				{#each CHART_RANGES as option (option)}
					<Tabs.Trigger value={option} class="px-2.5">{option}</Tabs.Trigger>
				{/each}
			</Tabs.List>
		</Tabs.Root>
	</Card.Header>
	<Card.Content>
		{#if data.length < 2}
			<p class="text-muted-foreground flex h-64 items-center justify-center text-sm sm:h-72">
				Not enough price history to chart this range yet.
			</p>
		{:else}
			<Chart.Container config={chartConfig} class="aspect-auto h-64 w-full sm:h-72">
				<LineChart
					{data}
					x="date"
					xScale={scaleUtc()}
					seriesLayout="overlap"
					legend
					tooltipContext={{ mode: 'bisect-x' }}
					series={[
						{ key: 'value', label: chartConfig.value.label, color: chartConfig.value.color },
						{ key: 'cost', label: chartConfig.cost.label, color: chartConfig.cost.color }
					]}
					props={{
						xAxis: {
							format: (v: Date) =>
								formatDate(
									v,
									longRange
										? { month: 'short', year: 'numeric' }
										: { month: 'short', day: 'numeric' }
								)
						},
						yAxis: { format: (v: number) => cad.format(v) }
					}}
				>
					{#snippet marks()}
						<Spline
							seriesKey="cost"
							curve={curveLinear}
							stroke={chartConfig.cost.color}
							strokeWidth={1.5}
							class="[stroke-dasharray:6_4]"
						/>
						<Spline
							seriesKey="value"
							curve={curveLinear}
							stroke={chartConfig.value.color}
							strokeWidth={2}
						/>
					{/snippet}
					{#snippet tooltip()}
						<Chart.Tooltip
							labelFormatter={(v: Date) => formatDate(v, { dateStyle: 'medium' })}
							indicator="line"
						/>
					{/snippet}
				</LineChart>
			</Chart.Container>
		{/if}
	</Card.Content>
	{#if partial || earlierHistory}
		<Card.Footer class="text-muted-foreground flex-col items-start gap-1 text-xs">
			{#if partial}
				<p>
					Value leaves out Holdings with no price yet on some of these dates, so it reads low until
					their prices start. Cost includes them.
				</p>
			{/if}
			{#if earlierHistory}
				<p>
					Starts at the first stored close: earlier history isn't charted. Cost still includes
					Transactions before then.
				</p>
			{/if}
		</Card.Footer>
	{/if}
</Card.Root>
