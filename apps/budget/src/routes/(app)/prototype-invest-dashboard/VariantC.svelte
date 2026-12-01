<!-- PROTOTYPE variant C: a daily briefing. Narrative first (what changed and why), then movers, allocation bar with expandable accounts, income, watchlist ranked by distance to target. No big tables. -->
<script lang="ts">
	import { BellIcon, BellRingIcon, ChevronDownIcon } from '@lucide/svelte';

	import {
		accountName,
		accountRollups,
		dividendsYtdCad,
		firedAlerts,
		fx,
		holdings,
		latestUpdate,
		money,
		pct,
		portfolio,
		recentDividends,
		signedMoney,
		tone,
		watchlist
	} from './fake-data';

	const fxEffectCad = holdings
		.filter((h) => h.currency === 'USD')
		.reduce((s, h) => s + h.valueNative * (fx.usdCad - fx.prevUsdCad), 0);
	const byDay = holdings.toSorted((a, b) => b.dayChangePct - a.dayChangePct);
	const gainers = byDay.slice(0, 3);
	const losers = byDay.slice(-3).reverse();
	const colors = ['bg-sky-500', 'bg-teal-500', 'bg-violet-500', 'bg-orange-500'];
	const nearTarget = watchlist
		.filter((w) => w.targetPrice)
		.map((w) => ({ ...w, gap: (w.close - (w.targetPrice ?? 0)) / (w.targetPrice ?? 1) }))
		.toSorted((a, b) => Math.abs(a.gap) - Math.abs(b.gap));

	let open = $state<string | null>(null);
</script>

<div class="mx-auto max-w-3xl space-y-10 pt-6">
	<header class="space-y-3">
		<p class="text-xs tracking-wide text-muted-foreground uppercase">Briefing · {latestUpdate.closeDate}</p>
		<h1 class="text-3xl leading-tight font-semibold tracking-tight md:text-4xl">
			Your portfolio closed at <span class="tabular-nums">{money(portfolio.valueCad, 'CAD', 0)}</span>,
			<span class={tone(portfolio.dayChangeCad)}>
				{portfolio.dayChangeCad >= 0 ? 'up' : 'down'} {money(Math.abs(portfolio.dayChangeCad), 'CAD', 0)} ({pct(portfolio.dayChangePct)})
			</span>.
		</h1>
		<p class="text-muted-foreground">
			The US dollar moved {pct((fx.usdCad - fx.prevUsdCad) / fx.prevUsdCad)} against CAD, which accounts for
			<span class="tabular-nums">{signedMoney(fxEffectCad, 'CAD', 0)}</span> of that. Since you started you're
			<span class="tabular-nums {tone(portfolio.returnCadAmount)}">{signedMoney(portfolio.returnCadAmount, 'CAD', 0)} ({pct(portfolio.returnCad, 1)})</span>
			including {money(portfolio.dividendsCad, 'CAD', 0)} of dividends.
		</p>
	</header>

	{#if firedAlerts.length}
		<section class="grid gap-3 sm:grid-cols-2">
			{#each firedAlerts as a (a.ticker)}
				<div class="rounded-xl border-2 border-amber-400 p-4">
					<div class="flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-400">
						<BellRingIcon class="size-4" /> Alert fired
					</div>
					<div class="mt-1 text-lg font-semibold">{a.ticker} closed at {money(a.close, a.currency)}</div>
					<div class="text-sm text-muted-foreground">
						{a.direction === 'above' ? 'At or above' : 'At or below'} {money(a.threshold, a.currency, 0)} · {a.held ? 'you hold this' : 'on your watchlist'} · now disarmed
					</div>
				</div>
			{/each}
		</section>
	{/if}

	<section class="grid gap-6 sm:grid-cols-2">
		{#each [{ title: 'Biggest gains today', list: gainers }, { title: 'Biggest drops today', list: losers }] as group (group.title)}
			<div>
				<h2 class="mb-2 text-sm font-semibold">{group.title}</h2>
				<ul class="divide-y">
					{#each group.list as h (h.accountId + h.ticker)}
						<li class="flex justify-between py-2 text-sm">
							<span><b>{h.ticker}</b> <span class="text-muted-foreground">{accountName(h.accountId)}</span></span>
							<span class="tabular-nums {tone(h.dayChangePct)}">{pct(h.dayChangePct)} · {signedMoney(h.dayChangeCad, 'CAD', 0)}</span>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</section>

	<section class="space-y-3">
		<h2 class="text-sm font-semibold">Where it is</h2>
		<div class="flex h-4 overflow-hidden rounded-full">
			{#each accountRollups as acc, i (acc.account.id)}
				<div class={colors[i]} style="width: {(acc.valueCad / portfolio.valueCad) * 100}%" title={acc.account.name}></div>
			{/each}
		</div>
		<div class="divide-y rounded-xl border">
			{#each accountRollups as acc, i (acc.account.id)}
				<div>
					<button
						class="flex w-full items-center gap-3 px-4 py-3 text-left text-sm"
						onclick={() => (open = open === acc.account.id ? null : acc.account.id)}
					>
						<span class="size-3 rounded-full {colors[i]}"></span>
						<span class="flex-1">
							<b>{acc.account.type}</b> <span class="text-muted-foreground">{acc.account.name}</span>
						</span>
						<span class="text-right tabular-nums">
							{money(acc.valueCad, 'CAD', 0)}
							<span class="block text-xs {tone(acc.returnCad)}">{pct(acc.returnCad, 1)} total</span>
						</span>
						<ChevronDownIcon class="size-4 transition {open === acc.account.id ? 'rotate-180' : ''}" />
					</button>
					{#if open === acc.account.id}
						<ul class="space-y-2 bg-muted/40 px-4 py-3 text-sm">
							{#each acc.holdings as h (h.ticker)}
								<li class="flex flex-wrap items-baseline gap-x-2">
									<b class="inline-flex items-center gap-1">{h.ticker}{#if h.armedAlert}<BellIcon class="size-3.5 text-amber-600" />{/if}</b>
									<span class="text-muted-foreground">{h.quantity} × {money(h.close, h.currency)}{h.stale ? ` (${h.closeDate})` : ''}</span>
									<span class="ml-auto tabular-nums">
										{money(h.valueCad, 'CAD', 0)}{#if h.currency !== 'CAD'}<span class="text-muted-foreground"> · {money(h.valueNative, h.currency, 0)}</span>{/if}
									</span>
									<span class="w-full text-xs text-muted-foreground sm:w-auto">
										return <span class={tone(h.returnCad)}>{pct(h.returnCad, 1)} CAD</span>{#if h.currency !== 'CAD'} / <span class={tone(h.returnNative)}>{pct(h.returnNative, 1)} USD</span>{/if}
									</span>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			{/each}
		</div>
	</section>

	<section class="space-y-3">
		<h2 class="text-sm font-semibold">Income · {money(dividendsYtdCad, 'CAD', 0)} this year</h2>
		<ol class="relative space-y-3 border-l pl-4 text-sm">
			{#each recentDividends as d (d.date + d.ticker)}
				<li>
					<span class="text-muted-foreground">{d.date}</span> — <b>{d.ticker}</b> paid {money(d.amountCad)}
					into {accountName(d.accountId)}{#if d.withholdingNative}<span class="text-muted-foreground"> ({money(d.withholdingNative, d.currency)} withheld)</span>{/if}
				</li>
			{/each}
		</ol>
	</section>

	<section class="space-y-3 pb-12">
		<h2 class="text-sm font-semibold">Watchlist · closest to target</h2>
		{#each nearTarget as w (w.ticker)}
			<div class="space-y-1 text-sm">
				<div class="flex justify-between">
					<span class="inline-flex items-center gap-1"><b>{w.ticker}</b>{#if w.armedAlert}<BellIcon class="size-3.5 text-amber-600" />{/if} <span class="text-muted-foreground">{w.note}</span></span>
					<span class="tabular-nums">{money(w.close, w.currency)} → {money(w.targetPrice ?? 0, w.currency, 0)}</span>
				</div>
				<div class="h-1.5 rounded-full bg-muted">
					<div class="h-1.5 rounded-full bg-indigo-500" style="width: {Math.max(5, 100 - Math.abs(w.gap) * 400)}%"></div>
				</div>
				<div class="text-xs text-muted-foreground">{pct(-w.gap, 1)} to target · {pct((w.close - w.priceWhenAdded) / w.priceWhenAdded, 1)} since added {w.addedOn}</div>
			</div>
		{/each}
		{#each watchlist.filter((w) => !w.targetPrice) as w (w.ticker)}
			<div class="text-sm text-muted-foreground"><b class="text-foreground">{w.ticker}</b> {money(w.close, w.currency)} · no target set</div>
		{/each}
	</section>
</div>
