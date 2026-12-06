<script lang="ts">
	import { scaleUtc } from 'd3-scale';
	import { curveLinear } from 'd3-shape';
	import { AnnotationLine, AnnotationPoint, LineChart, Spline } from 'layerchart';

	import { ALERT_DIRECTION_LABELS } from '#lib/alerts.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Chart from '#lib/components/ui/chart/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import type { PriceHistory, PriceLine, TransactionMarker } from '#lib/security-page.js';
	import {
		CHART_RANGES,
		type ChartRange,
		isWeeklyRange,
		pointsForRange,
		rangeStart
	} from '#lib/value-chart.js';

	// The Security page's price chart (#476): split-adjusted closes in today's share terms, a
	// dashed line for the Watchlist target and each armed Alert, and a marker on each buy and sell.

	interface Props {
		history: PriceHistory;
		lines: PriceLine[];
		markers: TransactionMarker[];
		currency: string;
		today: string;
	}

	let { history, lines, markers, currency, today }: Props = $props();

	let range = $state<ChartRange>('1Y');

	const chartConfig = {
		close: { label: 'Close', color: 'var(--chart-1)' }
	} satisfies Chart.ChartConfig;

	const toDate = (date: string) => new Date(`${date}T00:00:00Z`);

	const points = $derived(pointsForRange(history, range, today));
	const data = $derived(points.map((p) => ({ date: toDate(p.date), close: p.close })));
	const longRange = $derived(isWeeklyRange(range));
	const shownMarkers = $derived.by(() => {
		const start = rangeStart(range, today) ?? points[0]?.date ?? '';
		return markers.filter((m) => m.date >= start && m.date <= today);
	});

	// Widen the price axis so every line and marker is on the chart, not clipped off it.
	const yDomain = $derived.by(() => {
		const prices = [
			...data.map((d) => d.close),
			...lines.map((l) => l.price),
			...shownMarkers.map((m) => m.price)
		];
		if (prices.length === 0) return undefined;
		const min = Math.min(...prices);
		const max = Math.max(...prices);
		const pad = (max - min) * 0.05 || max * 0.05 || 1;
		return [Math.max(0, min - pad), max + pad];
	});

	const price = new Intl.NumberFormat('en-CA', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
	const formatDate = (date: Date, options: Intl.DateTimeFormatOptions) =>
		date.toLocaleDateString('en-CA', { ...options, timeZone: 'UTC' });

	const lineLabel = (line: PriceLine) =>
		line.kind === 'target'
			? `Target ${price.format(line.price)}`
			: `Alert ${ALERT_DIRECTION_LABELS[line.direction].toLowerCase()} ${price.format(line.price)}`;
</script>

<Card.Root class="gap-4">
	<Card.Header class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
		<div class="grid gap-1">
			<Card.Title class="text-base tracking-tight">Price ({currency})</Card.Title>
			<Card.Description>
				Split-adjusted closes, {longRange ? 'weekly' : 'daily'}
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
					y="close"
					xScale={scaleUtc()}
					{yDomain}
					tooltipContext={{ mode: 'bisect-x' }}
					series={[
						{ key: 'close', label: chartConfig.close.label, color: chartConfig.close.color }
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
						yAxis: { format: (v: number) => price.format(v) }
					}}
				>
					{#snippet marks()}
						{#each lines as line, i (i)}
							<AnnotationLine
								y={line.price}
								label={lineLabel(line)}
								labelPlacement="top-left"
								props={{
									line: {
										class:
											line.kind === 'target'
												? 'stroke-muted-foreground [stroke-dasharray:6_4]'
												: 'stroke-amber-500 [stroke-dasharray:3_3]'
									},
									label: { class: 'fill-muted-foreground text-[10px]' }
								}}
							/>
						{/each}
						<Spline
							seriesKey="close"
							curve={curveLinear}
							stroke={chartConfig.close.color}
							strokeWidth={2}
						/>
						{#each shownMarkers as marker, i (i)}
							<AnnotationPoint
								x={toDate(marker.date)}
								y={marker.price}
								r={4}
								label={marker.type === 'buy' ? 'B' : 'S'}
								labelPlacement={marker.type === 'buy' ? 'bottom' : 'top'}
								props={{
									circle: {
										class:
											marker.type === 'buy'
												? 'fill-emerald-600 stroke-background'
												: 'fill-destructive stroke-background'
									},
									label: { class: 'fill-foreground text-[10px] font-medium' }
								}}
							/>
						{/each}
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
	{#if markers.length > 0 || lines.length > 0}
		<Card.Footer class="text-muted-foreground flex-wrap gap-x-4 gap-y-1 text-xs">
			{#if markers.length > 0}
				<span><span class="font-medium text-emerald-600">B</span> buy</span>
				<span><span class="text-destructive font-medium">S</span> sell, at its price per share</span
				>
			{/if}
			{#if lines.length > 0}
				<span>Dashed lines: watchlist target and armed alerts</span>
			{/if}
		</Card.Footer>
	{/if}
</Card.Root>
