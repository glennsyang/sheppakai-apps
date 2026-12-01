<!-- PROTOTYPE variant A: hero numbers, alert strip, one section per account; dividends + watchlist in a side rail. -->
<script lang="ts">
	import { BellIcon, BellRingIcon } from '@lucide/svelte';

	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';

	import {
		accountRollups,
		dividendsTrailing12Cad,
		dividendsYtdCad,
		firedAlerts,
		fx,
		latestUpdate,
		money,
		pct,
		portfolio,
		recentDividends,
		signedMoney,
		tone,
		watchlist,
		accountName
	} from './fake-data';
</script>

<div class="space-y-6">
	<!-- Hero -->
	<section class="pt-4">
		<p class="text-sm text-muted-foreground">Portfolio value · closes of {latestUpdate.closeDate}</p>
		<p class="text-5xl font-semibold tracking-tight tabular-nums md:text-6xl">
			{money(portfolio.valueCad, 'CAD', 0)}
		</p>
		<div class="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
			<div>
				<span class="text-muted-foreground">Today</span>
				<span class="ml-2 font-medium tabular-nums {tone(portfolio.dayChangeCad)}">
					{signedMoney(portfolio.dayChangeCad)} ({pct(portfolio.dayChangePct)})
				</span>
			</div>
			<div>
				<span class="text-muted-foreground">Total return</span>
				<span class="ml-2 font-medium tabular-nums {tone(portfolio.returnCadAmount)}">
					{signedMoney(portfolio.returnCadAmount, 'CAD', 0)} ({pct(portfolio.returnCad, 1)})
				</span>
			</div>
			<div>
				<span class="text-muted-foreground">Cost</span>
				<span class="ml-2 tabular-nums">{money(portfolio.costCad, 'CAD', 0)}</span>
			</div>
			<div class="text-muted-foreground">USD/CAD {fx.usdCad.toFixed(4)}</div>
		</div>
	</section>

	<!-- Alerts fired at the latest Daily update -->
	{#if firedAlerts.length}
		<section
			class="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm dark:border-amber-800 dark:bg-amber-950/40"
		>
			<BellRingIcon class="size-4 text-amber-600" />
			<span class="font-medium">Fired at {latestUpdate.ranAt}:</span>
			{#each firedAlerts as a (a.ticker)}
				<span class="rounded-full bg-white px-3 py-1 tabular-nums shadow-xs dark:bg-black/30">
					<b>{a.ticker}</b> closed {money(a.close, a.currency)}
					{a.direction === 'above' ? '≥' : '≤'}
					{money(a.threshold, a.currency, 0)}
					{#if !a.held}<span class="text-muted-foreground"> · watchlist</span>{/if}
				</span>
			{/each}
		</section>
	{/if}

	<div class="grid gap-6 xl:grid-cols-[1fr_22rem]">
		<!-- Accounts -->
		<div class="space-y-6">
			{#each accountRollups as acc (acc.account.id)}
				<Card.Root>
					<Card.Header>
						<Card.Title class="flex flex-wrap items-baseline gap-x-3">
							{acc.account.name}
							<span class="text-xs font-normal text-muted-foreground">
								{acc.account.type} · {acc.account.baseCurrency}
							</span>
						</Card.Title>
						<Card.Action class="text-right">
							<div class="font-semibold tabular-nums">{money(acc.valueCad, 'CAD', 0)}</div>
							<div class="text-xs tabular-nums {tone(acc.dayChangeCad)}">
								{signedMoney(acc.dayChangeCad)} today · {pct(acc.returnCad, 1)} total
							</div>
						</Card.Action>
					</Card.Header>
					<Card.Content>
						<Table.Root>
							<Table.Header>
								<Table.Row>
									<Table.Head>Security</Table.Head>
									<Table.Head class="text-right">Qty</Table.Head>
									<Table.Head class="text-right">Close</Table.Head>
									<Table.Head class="text-right">Value</Table.Head>
									<Table.Head class="text-right">Today</Table.Head>
									<Table.Head class="text-right">Total return</Table.Head>
								</Table.Row>
							</Table.Header>
							<Table.Body>
								{#each acc.holdings as h (h.ticker)}
									<Table.Row>
										<Table.Cell>
											<div class="flex items-center gap-1.5 font-medium">
												{h.ticker}
												<span class="text-xs font-normal text-muted-foreground">{h.market}</span>
												{#if h.armedAlert}<BellIcon class="size-3.5 text-amber-600" />{/if}
											</div>
											<div class="max-w-48 truncate text-xs text-muted-foreground">{h.name}</div>
										</Table.Cell>
										<Table.Cell class="text-right tabular-nums">{h.quantity}</Table.Cell>
										<Table.Cell class="text-right tabular-nums">
											{money(h.close, h.currency)}
											{#if h.stale}<div class="text-xs text-amber-600">as of {h.closeDate}</div>{/if}
										</Table.Cell>
										<Table.Cell class="text-right tabular-nums">
											<div>{money(h.valueCad, 'CAD', 0)}</div>
											{#if h.currency !== 'CAD'}
												<div class="text-xs text-muted-foreground">{money(h.valueNative, h.currency, 0)}</div>
											{/if}
										</Table.Cell>
										<Table.Cell class="text-right tabular-nums {tone(h.dayChangeCad)}">
											{pct(h.dayChangePct)}
										</Table.Cell>
										<Table.Cell class="text-right tabular-nums">
											<div class={tone(h.returnCad)}>{pct(h.returnCad, 1)} CAD</div>
											{#if h.currency !== 'CAD'}
												<div class="text-xs {tone(h.returnNative)}">{pct(h.returnNative, 1)} USD</div>
											{/if}
										</Table.Cell>
									</Table.Row>
								{/each}
							</Table.Body>
						</Table.Root>
					</Card.Content>
				</Card.Root>
			{/each}
		</div>

		<!-- Side rail -->
		<aside class="space-y-6">
			<Card.Root>
				<Card.Header>
					<Card.Title>Dividends</Card.Title>
					<Card.Description>
						{money(dividendsYtdCad, 'CAD', 0)} this year · {money(dividendsTrailing12Cad, 'CAD', 0)} last 12 months
					</Card.Description>
				</Card.Header>
				<Card.Content class="space-y-2 text-sm">
					{#each recentDividends as d (d.date + d.ticker)}
						<div class="flex justify-between gap-2">
							<div>
								<span class="font-medium">{d.ticker}</span>
								<span class="text-xs text-muted-foreground">{accountName(d.accountId)} · {d.date}</span>
							</div>
							<div class="text-right tabular-nums">
								{money(d.amountCad)}
								{#if d.currency !== 'CAD'}
									<div class="text-xs text-muted-foreground">
										{money(d.amountNative, d.currency)}{d.withholdingNative
											? ` · ${money(d.withholdingNative, d.currency)} withheld`
											: ''}
									</div>
								{/if}
							</div>
						</div>
					{/each}
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header>
					<Card.Title>Watchlist</Card.Title>
				</Card.Header>
				<Card.Content class="space-y-3 text-sm">
					{#each watchlist as w (w.ticker)}
						{@const since = (w.close - w.priceWhenAdded) / w.priceWhenAdded}
						<div class="flex justify-between gap-2">
							<div>
								<div class="flex items-center gap-1.5 font-medium">
									{w.ticker}
									{#if w.armedAlert}<BellIcon class="size-3.5 text-amber-600" />{/if}
								</div>
								<div class="text-xs text-muted-foreground">{w.note || w.name}</div>
							</div>
							<div class="text-right tabular-nums">
								{money(w.close, w.currency)}
								<div class="text-xs">
									<span class={tone(since)}>{pct(since, 1)}</span>
									{#if w.targetPrice}<span class="text-muted-foreground"> · target {money(w.targetPrice, w.currency, 0)}</span>{/if}
								</div>
							</div>
						</div>
					{/each}
				</Card.Content>
			</Card.Root>
		</aside>
	</div>
</div>
