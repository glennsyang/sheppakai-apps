<script lang="ts">
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatMoney, formatPercent, formatSignedMoney } from '#lib/decimal.js';
	import { tone } from '#lib/tone.js';

	import type { PageData } from './$types';

	// The four tiles above the tabs (#452): Value, Today, Total return, Dividends this year with
	// this year's realized gains underneath. All in CAD.

	let {
		valuation,
		dividendsThisYear
	}: { valuation: NonNullable<PageData['valuation']>; dividendsThisYear: string } = $props();

	let portfolio = $derived(valuation.portfolio);
</script>

<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
	<Card.Root class="gap-1 py-4">
		<Card.Header class="px-4">
			<Card.Description>Value (CAD)</Card.Description>
			{#if portfolio.valueCad === null}
				<Card.Title class="text-muted-foreground text-2xl">—</Card.Title>
			{:else}
				<Card.Title class="text-2xl tabular-nums">{formatMoney(portfolio.valueCad)}</Card.Title>
			{/if}
		</Card.Header>
		{#if portfolio.awaitingPrice > 0 || portfolio.awaitingUsdCad > 0}
			<Card.Content class="text-muted-foreground px-4 text-xs">
				{#if portfolio.awaitingPrice > 0}
					<div>{portfolio.awaitingPrice} awaiting price, not included</div>
				{/if}
				{#if portfolio.awaitingUsdCad > 0}
					<div>{portfolio.awaitingUsdCad} awaiting USD/CAD, not included</div>
				{/if}
			</Card.Content>
		{/if}
	</Card.Root>

	<Card.Root class="gap-1 py-4">
		<Card.Header class="px-4">
			<Card.Description>Today (CAD)</Card.Description>
			{#if portfolio.todayCad === null}
				<Card.Title class="text-muted-foreground text-2xl">—</Card.Title>
			{:else}
				<Card.Title class="text-2xl tabular-nums {tone(portfolio.todayCad)}">
					{formatSignedMoney(portfolio.todayCad)}
				</Card.Title>
			{/if}
		</Card.Header>
		{#if portfolio.todayPct !== null}
			<Card.Content class="px-4 text-xs tabular-nums {tone(portfolio.todayPct, 3)}">
				{formatPercent(portfolio.todayPct)}
			</Card.Content>
		{/if}
	</Card.Root>

	<Card.Root class="gap-1 py-4">
		<Card.Header class="px-4">
			<Card.Description>Total return</Card.Description>
			{#if portfolio.totalReturnPct === null}
				<Card.Title class="text-muted-foreground text-2xl">—</Card.Title>
			{:else}
				<Card.Title class="text-2xl tabular-nums {tone(portfolio.totalReturnPct, 3)}">
					{formatPercent(portfolio.totalReturnPct)}
				</Card.Title>
			{/if}
		</Card.Header>
		{#if portfolio.totalReturnCad !== null}
			<Card.Content class="text-muted-foreground px-4 text-xs tabular-nums">
				{formatSignedMoney(portfolio.totalReturnCad)} CAD on {formatMoney(portfolio.investedCad)} invested
			</Card.Content>
		{/if}
	</Card.Root>

	<Card.Root class="gap-1 py-4">
		<Card.Header class="px-4">
			<Card.Description>Dividends this year (CAD)</Card.Description>
			<Card.Title class="text-2xl tabular-nums">{formatMoney(dividendsThisYear)}</Card.Title>
		</Card.Header>
		<Card.Content class="text-muted-foreground px-4 text-xs tabular-nums">
			{formatSignedMoney(valuation.realizedCadThisYear)} realized gains this year
		</Card.Content>
	</Card.Root>
</div>
