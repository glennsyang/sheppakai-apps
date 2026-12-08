<script lang="ts">
	import CoinsIcon from '@lucide/svelte/icons/coins';

	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { dec, formatMoney } from '#lib/decimal.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageData } from './$types';

	// Dividend income in CAD: the last 6 months as bars, this year's and the last 12 months'
	// totals, and every Dividend with its own FX rate's CAD amount.

	let { dividends }: { dividends: NonNullable<PageData['dividends']> } = $props();

	const monthLabel = new Intl.DateTimeFormat('en-CA', {
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const labelFor = (month: string) => monthLabel.format(new Date(`${month}-01T00:00:00Z`));

	let max = $derived(
		dividends.months.reduce((top, m) => (dec(m.cad).gt(top) ? dec(m.cad) : top), dec(0))
	);
	/** A bar's height as a percentage of the tallest; display only, so a number is fine here. */
	const heightOf = (cad: string) =>
		max.gt(0) ? Number(dec(cad).div(max).times(100).toFixed(1)) : 0;
</script>

<div class="space-y-4">
	<div class="grid gap-4 sm:grid-cols-2">
		<Card.Root>
			<Card.Header>
				<Card.Description>This year</Card.Description>
				<Card.Title class="text-2xl tabular-nums">{formatMoney(dividends.thisYear)} CAD</Card.Title>
			</Card.Header>
		</Card.Root>
		<Card.Root>
			<Card.Header>
				<Card.Description>Last 12 months</Card.Description>
				<Card.Title class="text-2xl tabular-nums">
					{formatMoney(dividends.last12Months)} CAD
				</Card.Title>
			</Card.Header>
		</Card.Root>
	</div>

	<Card.Root>
		<Card.Header>
			<Card.Title>Last 6 months</Card.Title>
			<Card.Description>Dividends received each month, in CAD.</Card.Description>
		</Card.Header>
		<Card.Content>
			<ol class="flex h-48 items-end gap-3" aria-label="Dividends received per month, in CAD">
				{#each dividends.months as m (m.month)}
					<li class="flex h-full flex-1 flex-col items-center justify-end gap-1">
						<span class="text-muted-foreground text-xs tabular-nums">{formatMoney(m.cad)}</span>
						<div
							class="bg-primary w-full max-w-12 rounded-t-sm"
							style:height="{heightOf(m.cad)}%"
							aria-hidden="true"
						></div>
						<span class="text-muted-foreground text-xs whitespace-nowrap">{labelFor(m.month)}</span>
					</li>
				{/each}
			</ol>
		</Card.Content>
	</Card.Root>

	{#if dividends.rows.length === 0}
		<Card.Root>
			<Card.Content class="flex flex-col items-center gap-2 py-10 text-center">
				<CoinsIcon class="text-muted-foreground size-8" aria-hidden="true" />
				<p class="font-medium">No dividends yet</p>
				<p class="text-muted-foreground text-sm">
					Record one on the <a class="underline" href="/transactions">Transactions</a> page.
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<div class="border-border border-b">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Date</Table.Head>
						<Table.Head>Security</Table.Head>
						<Table.Head>Account</Table.Head>
						<Table.Head class="text-right">Received</Table.Head>
						<Table.Head class="text-right">Withheld</Table.Head>
						<Table.Head class="text-right">CAD</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each dividends.rows as row (row.id)}
						<Table.Row>
							<Table.Cell class="whitespace-nowrap">{formatLocalTimestamp(row.date)}</Table.Cell>
							<Table.Cell>
								<span class="font-medium">{row.ticker}</span>
								<span class="text-muted-foreground text-xs">{row.market}</span>
							</Table.Cell>
							<Table.Cell>{row.accountName}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{formatMoney(row.amount)}
								<span class="text-muted-foreground text-xs">{row.currency}</span>
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{#if row.withholdingTax === '0'}
									<span class="text-muted-foreground">—</span>
								{:else}
									{formatMoney(row.withholdingTax)}
									<span class="text-muted-foreground text-xs">{row.currency}</span>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">{formatMoney(row.cad)}</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}
</div>
