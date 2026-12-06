<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import SplitIcon from '@lucide/svelte/icons/split';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { toast } from 'svelte-sonner';

	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatRatio } from '#lib/splits.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	// The glossary **Pending split**: one card each, with accept and dismiss. Cards for Alerts the
	// latest Daily update fired sit above these (`fired-alerts.svelte`).

	type PendingSplit = {
		id: string;
		ticker: string;
		market: string;
		exDate: string;
		numerator: string;
		denominator: string;
	};

	let { splits }: { splits: PendingSplit[] } = $props();

	let busy = $state<string | null>(null);

	/** Toasts the answer and reloads the cards, staying on the dashboard. */
	function respond(id: string, success: string): ReturnType<SubmitFunction> {
		busy = id;
		return async ({ result, update }) => {
			const { type, text } = actionMessage(result, { success, error: 'That didn’t work.' });
			toast[type](text);
			await update({ navigate: false });
			busy = null;
		};
	}
</script>

{#if splits.length > 0}
	<div class="grid gap-4 md:grid-cols-2">
		{#each splits as split (split.id)}
			<Card.Root>
				<Card.Header>
					<Card.Title class="flex items-center gap-2 text-base">
						<SplitIcon class="size-4" aria-hidden="true" />
						Pending split: {split.ticker}
						<span class="text-muted-foreground text-xs font-normal">{split.market}</span>
					</Card.Title>
					<Card.Description>
						The market data provider reports a {formatRatio(split.numerator, split.denominator)}
						split on {formatLocalTimestamp(split.exDate)}. A ratio like this is often a spin-off, so
						it has no effect until you accept it.
					</Card.Description>
				</Card.Header>
				<Card.Footer class="gap-2">
					<form
						method="POST"
						action="?/acceptSplit"
						use:enhance={() => respond(split.id, 'Split accepted.')}
					>
						<input type="hidden" name="id" value={split.id} />
						<Button type="submit" size="sm" disabled={busy === split.id}>Accept</Button>
					</form>
					<form
						method="POST"
						action="?/dismissSplit"
						use:enhance={() => respond(split.id, 'Split dismissed.')}
					>
						<input type="hidden" name="id" value={split.id} />
						<Button type="submit" size="sm" variant="outline" disabled={busy === split.id}>
							Dismiss
						</Button>
					</form>
				</Card.Footer>
			</Card.Root>
		{/each}
	</div>
{/if}
