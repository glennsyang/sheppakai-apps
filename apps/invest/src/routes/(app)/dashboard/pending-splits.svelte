<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import SplitIcon from '@lucide/svelte/icons/split';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { toast } from 'svelte-sonner';

	import { Button } from '#lib/components/ui/button/index.js';
	import { formatRatio } from '#lib/splits.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	// The glossary **Pending split**: one line each, with accept and dismiss. Lines for Alerts the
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

	/** Toasts the answer and reloads the lines, staying on the dashboard. */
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
	<section aria-label="Pending splits">
		<ul class="divide-border border-border divide-y border-b">
			{#each splits as split (split.id)}
				<li class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
					<SplitIcon class="text-warning hidden size-4 shrink-0 sm:block" aria-hidden="true" />
					<p class="min-w-0 flex-1 text-[0.9375rem]">
						<span class="font-bold">Pending split: {split.ticker}</span>
						<span class="text-muted-foreground text-xs">{split.market}</span>.
						<span class="text-muted-foreground">
							The market data provider reports a {formatRatio(split.numerator, split.denominator)}
							split on {formatLocalTimestamp(split.exDate)}. A ratio like this is often a spin-off,
							so it has no effect until you accept it.
						</span>
					</p>
					<div class="flex shrink-0 gap-2">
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
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}
