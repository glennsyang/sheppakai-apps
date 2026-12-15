<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	import type { BaseCurrency } from '#lib/accounts.js';
	import { formatCash } from '#lib/cash.js';
	import * as Select from '#lib/components/ui/select/index.js';

	// What could I buy: picks the Account whose Cash the page counts shares with. The choice is the
	// page's `?buyWith=` (read by its load), so it survives a reload; with none, the load picks the
	// only Account with Cash. Shows nothing while no Account has a cash start.

	interface Props {
		couldBuy: {
			accounts: { id: string; name: string }[];
			chosen: { id: string; baseCurrency: BaseCurrency; cash: string | null } | null;
		};
	}

	let { couldBuy }: Props = $props();

	const chosenName = $derived(
		couldBuy.accounts.find((a) => a.id === couldBuy.chosen?.id)?.name ?? null
	);

	function choose(id: string) {
		const url = new URL(page.url.href);
		url.searchParams.set('buyWith', id);
		// Reruns the load (it reads `buyWith`), leaving scroll and focus where they are.
		void goto(url, { replace: true, reset: false });
	}
</script>

{#if couldBuy.accounts.length > 0}
	<div class="flex flex-wrap items-center gap-2 text-sm">
		<span id="buy-with-label" class="text-muted-foreground">Buy with cash in</span>
		<Select.Root type="single" value={couldBuy.chosen?.id ?? ''} onValueChange={choose}>
			<Select.Trigger size="sm" aria-labelledby="buy-with-label" class="min-w-32">
				<span class="truncate">{chosenName ?? 'Pick an account'}</span>
			</Select.Trigger>
			<Select.Content>
				{#each couldBuy.accounts as account (account.id)}
					<Select.Item value={account.id} label={account.name} />
				{/each}
			</Select.Content>
		</Select.Root>
		{#if couldBuy.chosen?.cash != null}
			{@const cash = formatCash(couldBuy.chosen.cash)}
			<span class="tabular-nums {cash.belowZero ? 'text-destructive' : ''}">
				{cash.text}{couldBuy.chosen.baseCurrency === 'USD' ? ' USD' : ''}
			</span>
		{/if}
	</div>
{/if}
