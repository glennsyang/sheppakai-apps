<script lang="ts">
	import BellRingIcon from '@lucide/svelte/icons/bell-ring';

	import { ALERT_DIRECTION_LABELS } from '#lib/alerts.js';
	import { formatMoney } from '#lib/decimal.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageData } from './$types';

	// The Alerts the latest Daily update fired, as large cards at the top of the dashboard (#452,
	// variant C). Each one is fired, so it isn't checked again until re-armed on the Alerts page.

	let { alerts }: { alerts: PageData['firedAlerts'] } = $props();
</script>

{#if alerts.length > 0}
	<section class="grid gap-4 sm:grid-cols-2" aria-label="Alerts fired at the latest daily update">
		{#each alerts as alert (alert.id)}
			<div class="rounded-xl border-2 border-amber-400 p-4">
				<div class="flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-400">
					<BellRingIcon class="size-4" aria-hidden="true" />
					Alert fired
				</div>
				<div class="mt-1 text-lg font-semibold">
					{alert.ticker} closed at
					<span class="tabular-nums">${formatMoney(alert.firedClose ?? '0')}</span>
					<span class="text-muted-foreground text-sm font-normal">{alert.currency}</span>
				</div>
				<div class="text-muted-foreground text-sm">
					{ALERT_DIRECTION_LABELS[alert.direction]}
					<span class="tabular-nums">${formatMoney(alert.shownPrice)}</span>{alert.splitAdjusted
						? ' (split-adjusted)'
						: ''}
					· {alert.firedDate ? formatLocalTimestamp(alert.firedDate) : ''} ·
					<a href="/alerts" class="underline underline-offset-2">re-arm on Alerts</a>
				</div>
			</div>
		{/each}
	</section>
{/if}
