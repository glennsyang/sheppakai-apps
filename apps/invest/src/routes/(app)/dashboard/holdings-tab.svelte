<script lang="ts">
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import BellIcon from '@lucide/svelte/icons/bell';
	import WalletIcon from '@lucide/svelte/icons/wallet';

	import { accountHue } from '#lib/account-hue.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { dec, formatMoney, formatPercent, formatShare, formatSignedMoney } from '#lib/decimal.js';
	import { tone } from '#lib/tone.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageData } from './$types';

	// The Holdings, set like a timetable. Each Account keeps one hue on its chip and column
	// group; picking an Account recedes the others rather than hiding them; notes are reference
	// marks († ‡ §) with a printed key at the foot. A CAD / native toggle for Value and Today, and
	// sortable columns. Three widths:
	// - lg and up: a Security per row and each Account a column group (Qty, Value, Return of that
	//   Holding), then Close, Value and Today across all Accounts. Return stays per Holding: each
	//   Account has its own average cost, so it is never added up across Accounts.
	// - sm to lg: one row per Holding, every figure in a column.
	// - phones: one line per Holding with what it is worth and how it moved today.

	let {
		valuation,
		armedSecurityIds,
		firedSecurityIds
	}: {
		valuation: NonNullable<PageData['valuation']>;
		/** Securities with an armed Alert: their rows show a bell. */
		armedSecurityIds: string[];
		/** Securities whose Alert fired at the latest Daily update: their rows are marked †. */
		firedSecurityIds: string[];
	} = $props();

	let hueOf = $derived(
		new Map(valuation.accounts.map((account, index) => [account.id, accountHue(index)]))
	);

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

	let rows = $derived(valuation.rows.toSorted(compare));
	const receded = (r: Row) => accountFilter !== null && r.accountId !== accountFilter;
	const awaiting = (r: Row) => r.latestClose === null || r.valueCad === null;

	// Only the marks some row carries get a line in the key.
	let marks = $derived({
		fired: rows.some((r) => firedSecurityIds.includes(r.securityId)),
		awaiting: rows.some(awaiting),
		stale: rows.some((r) => r.latestClose?.stale)
	});

	// --- The timetable (lg and up): one line per Security, Accounts as column groups ---

	type Line = {
		securityId: string;
		ticker: string;
		market: string;
		currency: string;
		latestClose: Row['latestClose'];
		byAccount: Map<string, Row>;
		value: string | null;
		today: string | null;
		todayPct: string | null;
	};

	/** Adds the figures up; `null` when any is (awaiting price or USD/CAD), so a total never reads low. */
	function total(values: (string | null)[]): string | null {
		if (values.some((v) => v === null)) return null;
		return values.reduce((sum, v) => sum.plus(v ?? '0'), dec(0)).toString();
	}

	let lines = $derived.by(() => {
		const bySecurity = new Map<string, Row[]>();
		for (const row of valuation.rows) {
			bySecurity.set(row.securityId, [...(bySecurity.get(row.securityId) ?? []), row]);
		}
		return [...bySecurity.values()].map((held): Line => {
			const first = held[0];
			const value = total(held.map((r) => (native ? r.valueNative : r.valueCad)));
			const today = total(held.map((r) => (native ? r.todayNative : r.todayCad)));
			// One Holding: its own daily change. Several: today's change against yesterday's value.
			const single = held.length === 1 ? (native ? first.todayPctNative : first.todayPctCad) : null;
			const yesterday = value !== null && today !== null ? dec(value).minus(today) : null;
			const todayPct =
				held.length === 1
					? single
					: yesterday !== null && yesterday.gt(0)
						? dec(today ?? '0')
								.div(yesterday)
								.toString()
						: null;
			return {
				securityId: first.securityId,
				ticker: first.ticker,
				market: first.market,
				currency: first.currency,
				latestClose: held.find((r) => r.latestClose)?.latestClose ?? null,
				byAccount: new Map(held.map((r) => [r.accountId, r])),
				value,
				today,
				todayPct
			};
		});
	});

	function compareLines(a: Line, b: Line): number {
		const sign = sort.descending ? -1 : 1;
		if (sort.key === 'security') return sign * a.ticker.localeCompare(b.ticker);
		const x = sort.key === 'today' ? a.todayPct : a.value;
		const y = sort.key === 'today' ? b.todayPct : b.value;
		if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
		return sign * dec(x).cmp(y);
	}

	let sortedLines = $derived(lines.toSorted(compareLines));
	const recededAccount = (accountId: string) =>
		accountFilter !== null && accountId !== accountFilter;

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
			{#if sort.key === key}
				{#if sort.descending}
					<ArrowDownIcon class="size-3.5" aria-hidden="true" />
				{:else}
					<ArrowUpIcon class="size-3.5" aria-hidden="true" />
				{/if}
			{/if}
		</button>
	</Table.Head>
{/snippet}

{#snippet chip(label: string, id: string | null, valueCad?: string | null)}
	<Button
		size="sm"
		class="shrink-0"
		variant={accountFilter === id ? 'default' : 'outline'}
		aria-pressed={accountFilter === id}
		onclick={() => (accountFilter = id)}
	>
		{#if id !== null}
			<span
				class="size-2.5 shrink-0 rounded-[1px]"
				style:background={hueOf.get(id)}
				aria-hidden="true"
			></span>
		{/if}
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

{#snippet marksFor(securityId: string, isAwaiting: boolean, isStale: boolean)}
	{#if firedSecurityIds.includes(securityId)}
		<span class="ref-mark" title="Alert fired at the latest Daily update">†</span>
	{/if}
	{#if isAwaiting}
		<span class="ref-mark" title="Awaiting price or USD/CAD">‡</span>
	{/if}
	{#if isStale}
		<span class="ref-mark" title="Close older than the newest on its market">§</span>
	{/if}
	{#if armedSecurityIds.includes(securityId)}
		<BellIcon class="text-warning ml-0.5 inline size-3.5" aria-label="Alert armed" />
	{/if}
{/snippet}

{#snippet phoneList()}
	<ul class="border-rule divide-border divide-y border-t-2 sm:hidden">
		{#each rows as row (`${row.accountId}.${row.securityId}`)}
			{const value = $derived(native ? row.valueNative : row.valueCad)}
			{const today = $derived(native ? row.todayNative : row.todayCad)}
			{const todayPct = $derived(native ? row.todayPctNative : row.todayPctCad)}
			<li
				class={[
					'flex items-start justify-between gap-4 py-3 transition-opacity duration-200',
					receded(row) && 'opacity-35'
				]}
			>
				<div class="min-w-0">
					<p>
						<a class="font-bold" href="/securities/{row.securityId}">{row.ticker}</a>
						<span class="text-muted-foreground text-xs">{row.market}</span>
						{@render marksFor(row.securityId, awaiting(row), !!row.latestClose?.stale)}
					</p>
					<p class="text-muted-foreground mt-0.5 flex items-center gap-2 text-xs">
						<span
							class="size-2.5 shrink-0 rounded-[1px]"
							style:background={hueOf.get(row.accountId)}
							aria-hidden="true"
						></span>
						<span class="truncate">{row.accountName} · {row.quantity} sh</span>
					</p>
				</div>
				<div class="shrink-0 text-right">
					{#if value === null}
						<p class="text-muted-foreground text-sm italic">
							{row.valueNative !== null ? 'awaiting USD/CAD' : 'awaiting price'}
						</p>
					{:else}
						<p class="font-semibold">
							{formatMoney(value)}
							<span class="text-muted-foreground text-xs font-normal">
								{native ? row.currency : 'CAD'}
							</span>
						</p>
					{/if}
					{#if today !== null}
						<p class="text-xs {tone(today)}">
							{formatSignedMoney(today)}
							{#if todayPct !== null}· {formatPercent(todayPct)}{/if}
						</p>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet timetable()}
	<div class="border-rule hidden border-t-2 lg:block">
		<Table.Root>
			<Table.Header>
				<Table.Row class="border-0 hover:bg-transparent">
					<Table.Head class="h-auto pt-3"></Table.Head>
					{#each valuation.accounts as account (account.id)}
						<Table.Head
							colspan={3}
							class={[
								'h-auto border-b-[3px] pt-3 pb-1.5 text-center transition-opacity duration-200',
								recededAccount(account.id) && 'opacity-35'
							]}
							style="border-bottom-color: {hueOf.get(account.id)}"
						>
							{account.name}
						</Table.Head>
					{/each}
					<Table.Head colspan={3} class="border-rule h-auto border-b-[3px] pt-3 pb-1.5 text-center">
						All accounts
					</Table.Head>
				</Table.Row>
				<Table.Row>
					{@render sortHead('Security', 'security', false)}
					{#each valuation.accounts as account (account.id)}
						{const dim = $derived(recededAccount(account.id) && 'opacity-35')}
						<Table.Head class={['border-border border-l text-right', dim]}>Qty</Table.Head>
						<Table.Head class={['text-right', dim]}>Value</Table.Head>
						<Table.Head class={['text-right', dim]}>Return</Table.Head>
					{/each}
					<Table.Head class="border-border border-l text-right">Close</Table.Head>
					{@render sortHead('Value', 'value')}
					{@render sortHead('Today', 'today')}
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each sortedLines as line (line.securityId)}
					<Table.Row>
						<Table.Cell>
							<a class="font-bold hover:underline" href="/securities/{line.securityId}">
								{line.ticker}
							</a>
							<span class="text-muted-foreground text-xs">{line.market}</span>
							{@render marksFor(
								line.securityId,
								[...line.byAccount.values()].some(awaiting),
								!!line.latestClose?.stale
							)}
						</Table.Cell>
						{#each valuation.accounts as account (account.id)}
							{const row = $derived(line.byAccount.get(account.id))}
							{const dim = $derived(recededAccount(account.id) && 'opacity-35')}
							{#if !row}
								<Table.Cell
									class={['text-muted-foreground border-border border-l text-right', dim]}
								>
									—
								</Table.Cell>
								<Table.Cell class={['text-muted-foreground text-right', dim]}>—</Table.Cell>
								<Table.Cell class={['text-muted-foreground text-right', dim]}>—</Table.Cell>
							{:else}
								{const value = $derived(native ? row.valueNative : row.valueCad)}
								{const ret = $derived(native ? row.totalReturnNative : row.totalReturnCad)}
								<Table.Cell class={['border-border border-l text-right', dim]}>
									{row.quantity}
								</Table.Cell>
								<Table.Cell class={['text-right', dim]}>
									{#if value === null}
										<span class="text-muted-foreground text-xs italic">awaiting</span>
									{:else}
										{formatMoney(value)}
									{/if}
								</Table.Cell>
								<Table.Cell class={['text-right', dim, ret && tone(ret.amount)]}>
									{ret?.pct ? formatPercent(ret.pct) : '—'}
								</Table.Cell>
							{/if}
						{/each}
						<Table.Cell class="border-border border-l text-right">
							{#if line.latestClose === null}
								<span class="text-muted-foreground text-xs italic">awaiting price</span>
							{:else}
								{formatMoney(line.latestClose.close)}
								<span class="text-muted-foreground text-xs">{line.currency}</span>
							{/if}
						</Table.Cell>
						<Table.Cell class="text-right font-semibold">
							{#if line.value === null}
								<span class="text-muted-foreground font-normal">—</span>
							{:else}
								{formatMoney(line.value)}
								<span class="text-muted-foreground text-xs font-normal">
									{native ? line.currency : 'CAD'}
								</span>
							{/if}
						</Table.Cell>
						<Table.Cell class="text-right {tone(line.today)}">
							{#if line.today === null}
								<span class="text-muted-foreground">—</span>
							{:else}
								{formatSignedMoney(line.today)}
								{#if line.todayPct !== null}
									<div class="text-xs">{formatPercent(line.todayPct)}</div>
								{/if}
							{/if}
						</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
	</div>
{/snippet}

{#if valuation.rows.length === 0}
	<div class="border-border flex flex-col items-center gap-2 border-y py-12 text-center">
		<WalletIcon class="text-muted-foreground size-8" aria-hidden="true" />
		<p class="font-semibold">No holdings yet</p>
		<p class="text-muted-foreground text-sm">
			Record a buy on the <a class="underline" href="/transactions?add=trade">Transactions</a> page.
		</p>
	</div>
{:else}
	<div class="space-y-3">
		<!-- Phones: the toggle sits above, so the chips get the full width and the next one bleeds
			off the edge, showing the row scrolls. -->
		<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
			<div
				class="-mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
			>
				{@render chip('All accounts', null)}
				{#each valuation.accounts as account (account.id)}
					{@render chip(account.name, account.id, account.valueCad)}
				{/each}
			</div>
			<div
				class="-order-1 flex shrink-0 items-center gap-4 self-end sm:order-none sm:self-auto"
				role="group"
				aria-label="Value and Today in"
			>
				{#each [false, true] as option (option)}
					<button
						type="button"
						aria-pressed={native === option}
						onclick={() => (native = option)}
						class={[
							'label-caps focus-visible:ring-ring/50 border-b-[3px] pt-1 pb-0.5 outline-none focus-visible:ring-[3px]',
							native === option
								? 'border-rule text-foreground'
								: 'text-muted-foreground hover:text-foreground border-transparent'
						]}
					>
						{option ? 'Native' : 'CAD'}
					</button>
				{/each}
			</div>
		</div>

		{@render phoneList()}
		{@render timetable()}

		<div class="border-rule hidden border-t-2 sm:block lg:hidden">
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
						{const unit = $derived(native ? row.currency : 'CAD')}
						{const value = $derived(native ? row.valueNative : row.valueCad)}
						{const today = $derived(native ? row.todayNative : row.todayCad)}
						{const todayPct = $derived(native ? row.todayPctNative : row.todayPctCad)}
						<Table.Row class={['transition-opacity duration-200', receded(row) && 'opacity-35']}>
							<Table.Cell>
								<a class="font-bold hover:underline" href="/securities/{row.securityId}">
									{row.ticker}
								</a>
								<span class="text-muted-foreground text-xs">{row.market}</span>
								{#if firedSecurityIds.includes(row.securityId)}
									<span class="ref-mark" title="Alert fired at the latest Daily update">†</span>
								{/if}
								{#if awaiting(row)}
									<span class="ref-mark" title="Awaiting price or USD/CAD">‡</span>
								{/if}
								{#if armedSecurityIds.includes(row.securityId)}
									<BellIcon class="text-warning ml-1 inline size-3.5" aria-label="Alert armed" />
								{/if}
							</Table.Cell>
							<Table.Cell class="text-muted-foreground">
								<span class="inline-flex items-center gap-2">
									<span
										class="size-2.5 shrink-0 rounded-[1px]"
										style:background={hueOf.get(row.accountId)}
										aria-hidden="true"
									></span>
									{row.accountName}
								</span>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{row.quantity}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.latestClose === null}
									<span class="text-muted-foreground text-xs italic">awaiting price</span>
								{:else}
									{formatMoney(row.latestClose.close)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
									{#if row.latestClose.stale}
										<div class="text-warning text-xs">
											<span class="ref-mark">§</span> as of {formatLocalTimestamp(
												row.latestClose.date
											)}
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
											<span class="text-xs">
												{formatSignedMoney(row.totalReturnCad.amount)} CAD
											</span>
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
		</div>
		{#if marks.fired || marks.awaiting || marks.stale}
			<ul class="text-muted-foreground flex flex-wrap gap-x-8 gap-y-1 text-xs">
				{#if marks.fired}
					<li>
						<span class="ref-mark" aria-hidden="true">†</span> Alert fired at the latest Daily update
					</li>
				{/if}
				{#if marks.awaiting}
					<li>
						<span class="ref-mark" aria-hidden="true">‡</span> Awaiting price or USD/CAD: left out of
						the totals
					</li>
				{/if}
				{#if marks.stale}
					<li>
						<span class="ref-mark" aria-hidden="true">§</span> Close older than the newest on its market:
						not updated in the last Daily update
					</li>
				{/if}
			</ul>
		{/if}
	</div>
{/if}
