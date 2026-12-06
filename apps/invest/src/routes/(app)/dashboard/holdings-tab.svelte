<script lang="ts">
	import BellIcon from '@lucide/svelte/icons/bell';
	import WalletIcon from '@lucide/svelte/icons/wallet';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { dec, formatMoney, formatPercent, formatShare, formatSignedMoney } from '#lib/decimal.js';
	import { tone } from '#lib/tone.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageData } from './$types';

	// One flat Holdings table across Accounts (#452, variant B): filter chips with each Account's
	// CAD value, a CAD / native toggle for Value and Today, and sortable columns. Total return
	// shows CAD and, for a foreign Holding, native underneath.

	let {
		valuation,
		armedSecurityIds
	}: {
		valuation: NonNullable<PageData['valuation']>;
		/** Securities with an armed Alert: their rows show a bell. */
		armedSecurityIds: string[];
	} = $props();

	type Row = (typeof valuation.rows)[number];
	type SortKey = 'security' | 'value' | 'today' | 'return';

	let accountFilter = $state<string | null>(null);
	let native = $state(false);
	let sort = $state<{ key: SortKey; descending: boolean }>({ key: 'value', descending: true });

	/**
	 * The decimal a column sorts on: Value and Today follow the CAD / native toggle, like the
	 * figures shown. `null` (awaiting price, no daily change) sorts last.
	 */
	const sortValue: Record<Exclude<SortKey, 'security'>, (r: Row) => string | null> = {
		value: (r) => (native ? r.valueNative : r.valueCad),
		today: (r) => (native ? r.todayPctNative : r.todayPctCad),
		return: (r) => r.totalReturnCad?.pct ?? null
	};

	function compare(a: Row, b: Row): number {
		const sign = sort.descending ? -1 : 1;
		if (sort.key === 'security') {
			return (
				sign * (a.ticker.localeCompare(b.ticker) || a.accountName.localeCompare(b.accountName))
			);
		}
		const x = sortValue[sort.key](a);
		const y = sortValue[sort.key](b);
		if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
		return sign * dec(x).cmp(y);
	}

	let rows = $derived(
		valuation.rows
			.filter((r) => accountFilter === null || r.accountId === accountFilter)
			.toSorted(compare)
	);
	let staleRows = $derived(rows.filter((r) => r.latestClose?.stale));

	function sortBy(key: SortKey) {
		sort =
			sort.key === key
				? { key, descending: !sort.descending }
				: { key, descending: key !== 'security' };
	}

	const ariaSort = (key: SortKey) =>
		sort.key === key ? (sort.descending ? 'descending' : 'ascending') : 'none';
</script>

{#snippet sortHead(label: string, key: SortKey, right = true)}
	<Table.Head class={right ? 'text-right' : ''} aria-sort={ariaSort(key)}>
		<button
			type="button"
			class="hover:text-foreground inline-flex items-center gap-1 {sort.key === key
				? 'text-foreground font-semibold'
				: ''}"
			onclick={() => sortBy(key)}
		>
			{label}
			{#if sort.key === key}<span aria-hidden="true">{sort.descending ? '↓' : '↑'}</span>{/if}
		</button>
	</Table.Head>
{/snippet}

{#snippet chip(label: string, id: string | null, valueCad?: string | null)}
	<Button
		size="sm"
		variant={accountFilter === id ? 'default' : 'outline'}
		class="rounded-full"
		aria-pressed={accountFilter === id}
		onclick={() => (accountFilter = id)}
	>
		{label}
		{#if valueCad === null}
			<span class="text-xs opacity-70">
				{valuation.rows.some((r) => r.accountId === id && r.valueNative !== null)
					? 'awaiting USD/CAD'
					: 'awaiting price'}
			</span>
		{:else if valueCad !== undefined}
			<span class="tabular-nums opacity-70">{formatMoney(valueCad)}</span>
		{/if}
	</Button>
{/snippet}

{#if valuation.rows.length === 0}
	<Card.Root>
		<Card.Content class="flex flex-col items-center gap-2 py-10 text-center">
			<WalletIcon class="text-muted-foreground size-8" aria-hidden="true" />
			<p class="font-medium">No holdings yet</p>
			<p class="text-muted-foreground text-sm">
				Record a buy on the <a class="underline" href="/transactions">Transactions</a> page.
			</p>
		</Card.Content>
	</Card.Root>
{:else}
	<div class="space-y-3">
		<div class="flex flex-wrap items-center gap-2">
			{@render chip('All accounts', null)}
			{#each valuation.accounts as account (account.id)}
				{@render chip(account.name, account.id, account.valueCad)}
			{/each}
			<div class="ml-auto flex items-center gap-1" role="group" aria-label="Value and Today in">
				<Button
					size="sm"
					variant={native ? 'ghost' : 'secondary'}
					aria-pressed={!native}
					onclick={() => (native = false)}>CAD</Button
				>
				<Button
					size="sm"
					variant={native ? 'secondary' : 'ghost'}
					aria-pressed={native}
					onclick={() => (native = true)}>Native</Button
				>
			</div>
		</div>

		<Card.Root class="py-0">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						{@render sortHead('Security', 'security', false)}
						<Table.Head>Account</Table.Head>
						<Table.Head class="text-right">Qty</Table.Head>
						<Table.Head class="text-right">Close</Table.Head>
						{@render sortHead('Value', 'value')}
						<Table.Head class="text-right">Weight</Table.Head>
						{@render sortHead('Today', 'today')}
						{@render sortHead('Total return', 'return')}
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each rows as row (`${row.accountId}.${row.securityId}`)}
						{@const unit = native ? row.currency : 'CAD'}
						{@const value = native ? row.valueNative : row.valueCad}
						{@const today = native ? row.todayNative : row.todayCad}
						{@const todayPct = native ? row.todayPctNative : row.todayPctCad}
						<Table.Row>
							<Table.Cell>
								<a class="font-medium hover:underline" href="/securities/{row.securityId}"
									>{row.ticker}</a
								>
								<span class="text-muted-foreground text-xs">{row.market}</span>
								{#if armedSecurityIds.includes(row.securityId)}
									<BellIcon
										class="ml-1 inline size-3.5 text-amber-600 dark:text-amber-400"
										aria-label="Alert armed"
									/>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-muted-foreground">{row.accountName}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{row.quantity}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.latestClose === null}
									<span class="text-muted-foreground text-xs italic">awaiting price</span>
								{:else}
									{formatMoney(row.latestClose.close)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
									{#if row.latestClose.stale}
										<div class="text-xs text-amber-600 dark:text-amber-400">
											as of {formatLocalTimestamp(row.latestClose.date)}
										</div>
									{/if}
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if value === null && row.valueNative !== null}
									<span class="text-muted-foreground text-xs italic">awaiting USD/CAD</span>
								{:else if value === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									{formatMoney(value)}
									<span class="text-muted-foreground text-xs">{unit}</span>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-muted-foreground text-right tabular-nums">
								{row.valueCad === null || valuation.portfolio.valueCad === null
									? '—'
									: formatShare(row.valueCad, valuation.portfolio.valueCad)}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums {tone(today)}">
								{#if today === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									{formatSignedMoney(today)}
									{#if todayPct !== null}
										<div class="text-xs">{formatPercent(todayPct)}</div>
									{/if}
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.totalReturnCad === null && row.totalReturnNative === null}
									<span class="text-muted-foreground">—</span>
								{:else}
									{#if row.totalReturnCad === null}
										<div class="text-muted-foreground text-xs italic">awaiting USD/CAD</div>
									{:else}
										<div class={tone(row.totalReturnCad.amount)}>
											{row.totalReturnCad.pct === null
												? '—'
												: formatPercent(row.totalReturnCad.pct)}
											<span class="text-xs">{formatSignedMoney(row.totalReturnCad.amount)} CAD</span
											>
										</div>
									{/if}
									{#if row.currency !== 'CAD' && row.totalReturnNative}
										<div class="text-xs {tone(row.totalReturnNative.amount)}">
											{row.totalReturnNative.pct === null
												? '—'
												: formatPercent(row.totalReturnNative.pct)}
											{formatSignedMoney(row.totalReturnNative.amount)}
											{row.currency}
										</div>
									{/if}
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</Card.Root>
		{#if staleRows.length > 0}
			<p class="text-muted-foreground text-xs">
				A close marked “as of” is older than the newest close on its market: its price wasn’t
				updated in the last Daily update.
			</p>
		{/if}
	</div>
{/if}
