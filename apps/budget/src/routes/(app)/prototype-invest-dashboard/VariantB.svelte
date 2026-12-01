<!-- PROTOTYPE variant B: stat tiles, then tabs. Holdings = one flat sortable table across all accounts, CAD/native toggle. -->
<script lang="ts">
	import { BellIcon, BellRingIcon } from '@lucide/svelte';

	import * as Table from '#lib/components/ui/table/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';

	import {
		accountName,
		accountRollups,
		dividendsByMonthCad,
		dividendsTrailing12Cad,
		dividendsYtdCad,
		firedAlerts,
		holdings,
		latestUpdate,
		money,
		pct,
		portfolio,
		recentDividends,
		signedMoney,
		tone,
		watchlist,
		type Holding
	} from './fake-data';

	type SortKey = 'value' | 'day' | 'return' | 'ticker';
	let sortKey = $state<SortKey>('value');
	let showNative = $state(false);
	let accountFilter = $state('all');

	const sorters: Record<SortKey, (a: Holding, b: Holding) => number> = {
		value: (a, b) => b.valueCad - a.valueCad,
		day: (a, b) => b.dayChangePct - a.dayChangePct,
		return: (a, b) => b.returnCad - a.returnCad,
		ticker: (a, b) => a.ticker.localeCompare(b.ticker)
	};

	let rows = $derived(
		holdings.filter((h) => accountFilter === 'all' || h.accountId === accountFilter).toSorted(sorters[sortKey])
	);
	const maxDiv = Math.max(...dividendsByMonthCad.map((m) => m.cad));
</script>

{#snippet sortHead(label: string, key: SortKey, right = true)}
	<Table.Head class={right ? 'text-right' : ''}>
		<button class="hover:underline {sortKey === key ? 'font-semibold text-foreground' : ''}" onclick={() => (sortKey = key)}>
			{label}{sortKey === key ? ' ↓' : ''}
		</button>
	</Table.Head>
{/snippet}

<div class="space-y-4 pt-2">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h1 class="text-2xl font-semibold tracking-tight">Portfolio</h1>
		<span class="text-xs text-muted-foreground">Daily update {latestUpdate.ranAt}</span>
	</div>

	<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		<div class="rounded-lg border bg-card p-4">
			<div class="text-xs text-muted-foreground">Value (CAD)</div>
			<div class="text-xl font-semibold tabular-nums">{money(portfolio.valueCad, 'CAD', 0)}</div>
		</div>
		<div class="rounded-lg border bg-card p-4">
			<div class="text-xs text-muted-foreground">Today</div>
			<div class="text-xl font-semibold tabular-nums {tone(portfolio.dayChangeCad)}">{signedMoney(portfolio.dayChangeCad, 'CAD', 0)}</div>
			<div class="text-xs tabular-nums {tone(portfolio.dayChangeCad)}">{pct(portfolio.dayChangePct)}</div>
		</div>
		<div class="rounded-lg border bg-card p-4">
			<div class="text-xs text-muted-foreground">Total return</div>
			<div class="text-xl font-semibold tabular-nums {tone(portfolio.returnCad)}">{pct(portfolio.returnCad, 1)}</div>
			<div class="text-xs tabular-nums text-muted-foreground">{signedMoney(portfolio.returnCadAmount, 'CAD', 0)} on {money(portfolio.costCad, 'CAD', 0)}</div>
		</div>
		<div class="rounded-lg border bg-card p-4">
			<div class="text-xs text-muted-foreground">Dividends this year</div>
			<div class="text-xl font-semibold tabular-nums">{money(dividendsYtdCad, 'CAD', 0)}</div>
			<div class="text-xs tabular-nums text-muted-foreground">{money(portfolio.realizedCad, 'CAD', 0)} realized gains</div>
		</div>
	</div>

	{#each firedAlerts as a (a.ticker)}
		<div class="flex items-center gap-2 rounded-md bg-amber-100 px-3 py-2 text-sm dark:bg-amber-950/50">
			<BellRingIcon class="size-4 text-amber-600" />
			<b>{a.ticker}</b> closed at {money(a.close, a.currency)}, {a.direction} your {money(a.threshold, a.currency, 0)} alert.
			<span class="text-muted-foreground">Alert disarmed.</span>
		</div>
	{/each}

	<Tabs.Root value="holdings">
		<Tabs.List>
			<Tabs.Trigger value="holdings">Holdings ({holdings.length})</Tabs.Trigger>
			<Tabs.Trigger value="dividends">Dividends</Tabs.Trigger>
			<Tabs.Trigger value="watchlist">Watchlist ({watchlist.length})</Tabs.Trigger>
		</Tabs.List>

		<Tabs.Content value="holdings" class="space-y-3">
			<div class="flex flex-wrap items-center gap-2 text-sm">
				<button class="rounded-full border px-3 py-1 {accountFilter === 'all' ? 'bg-foreground text-background' : ''}" onclick={() => (accountFilter = 'all')}>All accounts</button>
				{#each accountRollups as acc (acc.account.id)}
					<button
						class="rounded-full border px-3 py-1 {accountFilter === acc.account.id ? 'bg-foreground text-background' : ''}"
						onclick={() => (accountFilter = acc.account.id)}
					>
						{acc.account.type} <span class="tabular-nums opacity-70">{money(acc.valueCad, 'CAD', 0)}</span>
					</button>
				{/each}
				<label class="ml-auto flex items-center gap-2">
					<input type="checkbox" bind:checked={showNative} /> Show native currency
				</label>
			</div>

			<Table.Root>
				<Table.Header>
					<Table.Row>
						{@render sortHead('Security', 'ticker', false)}
						<Table.Head>Account</Table.Head>
						<Table.Head class="text-right">Qty</Table.Head>
						<Table.Head class="text-right">Close</Table.Head>
						{@render sortHead('Value', 'value')}
						<Table.Head class="text-right">Weight</Table.Head>
						{@render sortHead('Today', 'day')}
						{@render sortHead('Total return', 'return')}
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each rows as h (h.accountId + h.ticker)}
						<Table.Row>
							<Table.Cell class="font-medium">
								<span class="inline-flex items-center gap-1">
									{h.ticker}<span class="text-xs font-normal text-muted-foreground">.{h.market}</span>
									{#if h.armedAlert}<BellIcon class="size-3.5 text-amber-600" />{/if}
								</span>
							</Table.Cell>
							<Table.Cell class="text-muted-foreground">{accountName(h.accountId)}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{h.quantity}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{money(h.close, h.currency)}{#if h.stale}<span class="text-amber-600" title="Close from {h.closeDate}"> *</span>{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{showNative ? money(h.valueNative, h.currency, 0) : money(h.valueCad, 'CAD', 0)}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums text-muted-foreground">
								{((h.valueCad / portfolio.valueCad) * 100).toFixed(1)}%
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums {tone(showNative ? h.dayChangeNative : h.dayChangeCad)}">
								{showNative ? signedMoney(h.dayChangeNative, h.currency, 0) : signedMoney(h.dayChangeCad, 'CAD', 0)}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums {tone(showNative ? h.returnNative : h.returnCad)}">
								{pct(showNative ? h.returnNative : h.returnCad, 1)}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
			<p class="text-xs text-muted-foreground">* close is older than the latest Daily update (market holiday).</p>
		</Tabs.Content>

		<Tabs.Content value="dividends" class="space-y-4">
			<div class="flex h-32 items-end gap-3">
				{#each dividendsByMonthCad as m (m.month)}
					<div class="flex flex-1 flex-col items-center gap-1">
						<span class="text-xs tabular-nums text-muted-foreground">{money(m.cad, 'CAD', 0)}</span>
						<div class="w-full rounded-t bg-indigo-500" style="height: {(m.cad / maxDiv) * 80}px"></div>
						<span class="text-xs">{m.month}</span>
					</div>
				{/each}
			</div>
			<p class="text-sm text-muted-foreground">
				{money(dividendsYtdCad, 'CAD', 0)} this year · {money(dividendsTrailing12Cad, 'CAD', 0)} last 12 months
			</p>
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Date</Table.Head><Table.Head>Security</Table.Head><Table.Head>Account</Table.Head>
						<Table.Head class="text-right">Received</Table.Head><Table.Head class="text-right">Withheld</Table.Head>
						<Table.Head class="text-right">CAD</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each recentDividends as d (d.date + d.ticker)}
						<Table.Row>
							<Table.Cell>{d.date}</Table.Cell><Table.Cell class="font-medium">{d.ticker}</Table.Cell>
							<Table.Cell class="text-muted-foreground">{accountName(d.accountId)}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{money(d.amountNative, d.currency)}</Table.Cell>
							<Table.Cell class="text-right tabular-nums text-muted-foreground">{d.withholdingNative ? money(d.withholdingNative, d.currency) : '—'}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{money(d.amountCad)}</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</Tabs.Content>

		<Tabs.Content value="watchlist">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Security</Table.Head><Table.Head class="text-right">Close</Table.Head>
						<Table.Head class="text-right">Since added</Table.Head><Table.Head class="text-right">Target</Table.Head>
						<Table.Head>Note</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each watchlist as w (w.ticker)}
						{@const since = (w.close - w.priceWhenAdded) / w.priceWhenAdded}
						<Table.Row>
							<Table.Cell class="font-medium">
								<span class="inline-flex items-center gap-1">{w.ticker}{#if w.armedAlert}<BellIcon class="size-3.5 text-amber-600" />{/if}</span>
								<div class="text-xs font-normal text-muted-foreground">{w.name}</div>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{money(w.close, w.currency)}</Table.Cell>
							<Table.Cell class="text-right tabular-nums {tone(since)}">{pct(since, 1)}<div class="text-xs text-muted-foreground">since {w.addedOn}</div></Table.Cell>
							<Table.Cell class="text-right tabular-nums">{w.targetPrice ? money(w.targetPrice, w.currency, 0) : '—'}</Table.Cell>
							<Table.Cell class="text-muted-foreground">{w.note}</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</Tabs.Content>
	</Tabs.Root>
</div>
