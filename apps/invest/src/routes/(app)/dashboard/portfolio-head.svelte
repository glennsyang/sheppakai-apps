<script lang="ts">
	import { formatCash } from '#lib/cash.js';
	import { formatMoney, formatPercent, formatSignedMoney } from '#lib/decimal.js';
	import { tone } from '#lib/tone.js';
	import { pointsForRange, type ValueHistory } from '#lib/value-chart.js';

	import type { PageData } from './$types';

	// The top of the dashboard, read first on a phone: the portfolio's CAD value at full scale and
	// today's change, then total return, dividends and realized gains this year (#452). All in CAD.

	let {
		valuation,
		cash,
		dividendsThisYear,
		history,
		today
	}: {
		valuation: NonNullable<PageData['valuation']>;
		/** Every Account's Cash in CAD; `null` while no Account has a cash start (shows nothing). */
		cash: PageData['cash'];
		dividendsThisYear: string;
		/** The last three months of it draw the trend line under the figures. */
		history: ValueHistory | null;
		today: string;
	} = $props();

	// Value over the last three months as an SVG polyline in a 300 × 40 box, low at the bottom.
	let trend = $derived.by(() => {
		const values = history ? pointsForRange(history, '3M', today).map((p) => p.value) : [];
		if (values.length < 2) return null;
		const low = Math.min(...values);
		const span = Math.max(...values) - low || 1;
		return values
			.map(
				(v, i) =>
					`${((i / (values.length - 1)) * 300).toFixed(1)},${(38 - ((v - low) / span) * 36).toFixed(1)}`
			)
			.join(' ');
	});

	let portfolio = $derived(valuation.portfolio);

	let cashFigure = $derived(cash === null ? null : formatCash(cash.totalCad));

	// "412,836.20" → dollars and cents, so the cents can sit a step smaller.
	let value = $derived.by(() => {
		if (portfolio.valueCad === null) return null;
		const [dollars, cents] = formatMoney(portfolio.valueCad).split('.');
		return { dollars, cents };
	});
</script>

<section
	aria-labelledby="portfolio-heading"
	class="grid gap-6 lg:grid-cols-[1fr_minmax(0,30rem)] lg:items-end"
>
	<div class="min-w-0">
		<h1 id="portfolio-heading" class="label-caps text-muted-foreground">Portfolio value · CAD</h1>
		{#if value === null}
			<p class="text-muted-foreground mt-2 text-[3.5rem] leading-none font-light">—</p>
		{:else}
			<p
				class="mt-2 text-[3.5rem] leading-none font-light tracking-[-0.03em] sm:text-[4.5rem] lg:text-[5.75rem]"
			>
				${value.dollars}<span
					class="text-muted-foreground ms-1 text-[0.4em] font-normal tracking-normal"
				>
					.{value.cents}
				</span>
			</p>
		{/if}
		<p class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-lg sm:text-xl">
			{#if portfolio.todayCad === null}
				<span class="text-muted-foreground">No change yet today</span>
			{:else}
				<span class="font-semibold {tone(portfolio.todayCad)}">
					{formatSignedMoney(portfolio.todayCad)}
					{#if portfolio.todayPct !== null}· {formatPercent(portfolio.todayPct)}{/if}
					today
				</span>
			{/if}
			<span class="text-muted-foreground">Cost ${formatMoney(portfolio.investedCad)}</span>
			{#if cash && cashFigure}
				<span class={cashFigure.belowZero ? 'text-destructive' : 'text-muted-foreground'}>
					Cash {cashFigure.text}
					{#if cash.awaitingUsdCad > 0 || cash.uncountable > 0}
						<span class="text-sm">
							({[
								cash.awaitingUsdCad > 0 && `${cash.awaitingUsdCad} awaiting USD/CAD`,
								cash.uncountable > 0 && `${cash.uncountable} can't be counted`
							]
								.filter(Boolean)
								.join(', ')}, not included)
						</span>
					{/if}
				</span>
			{/if}
		</p>
		{#if portfolio.awaitingPrice > 0 || portfolio.awaitingUsdCad > 0}
			<p class="text-muted-foreground mt-1 text-sm">
				<span class="ref-mark" aria-hidden="true">‡</span>
				{[
					portfolio.awaitingPrice > 0 && `${portfolio.awaitingPrice} awaiting price`,
					portfolio.awaitingUsdCad > 0 && `${portfolio.awaitingUsdCad} awaiting USD/CAD`
				]
					.filter(Boolean)
					.join(', ')}, not included.
			</p>
		{/if}
	</div>

	<div class="min-w-0">
		<dl class="border-border grid grid-cols-3 lg:border-s">
			<div class="pe-3 lg:ps-5">
				<dt class="label-caps text-muted-foreground">Total return</dt>
				{#if portfolio.totalReturnPct === null}
					<dd class="text-muted-foreground mt-1.5 text-xl sm:text-2xl">—</dd>
				{:else}
					<dd
						class="mt-1.5 text-xl font-medium sm:text-[1.75rem] {tone(portfolio.totalReturnPct, 3)}"
					>
						{formatPercent(portfolio.totalReturnPct)}
					</dd>
				{/if}
				{#if portfolio.totalReturnCad !== null}
					<dd class="text-muted-foreground mt-0.5 text-xs">
						{formatSignedMoney(portfolio.totalReturnCad)}
					</dd>
				{/if}
			</div>
			<div class="border-border border-s ps-3 pe-3 lg:ps-5">
				<dt class="label-caps text-muted-foreground">Dividends this year</dt>
				<dd class="mt-1.5 text-xl font-medium sm:text-[1.75rem]">
					${formatMoney(dividendsThisYear)}
				</dd>
			</div>
			<div class="border-border border-s ps-3 lg:ps-5">
				<dt class="label-caps text-muted-foreground">Realized this year</dt>
				<dd
					class="mt-1.5 text-xl font-medium sm:text-[1.75rem] {tone(valuation.realizedCadThisYear)}"
				>
					{formatSignedMoney(valuation.realizedCadThisYear)}
				</dd>
			</div>
		</dl>
		{#if trend}
			<figure class="mt-4 lg:ps-5">
				<svg viewBox="0 0 300 40" preserveAspectRatio="none" class="h-10 w-full" aria-hidden="true">
					<polyline
						points={trend}
						fill="none"
						stroke="var(--primary)"
						stroke-width="1.75"
						vector-effect="non-scaling-stroke"
						stroke-linejoin="round"
					/>
				</svg>
				<figcaption class="text-muted-foreground mt-1 text-xs">Value, last 3 months</figcaption>
			</figure>
		{/if}
	</div>
</section>
