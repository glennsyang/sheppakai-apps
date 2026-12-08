<script lang="ts">
	import { formatMoney } from '#lib/decimal.js';
	import { formatLocalTimestamp } from '#lib/utils/dates.js';

	import type { PageData } from './$types';

	// The Alerts the latest Daily update fired, one line each under the portfolio figures, marked †
	// like their Holdings rows (#452). Each is fired, so it isn't checked again until re-armed.

	let { alerts }: { alerts: PageData['firedAlerts'] } = $props();
</script>

{#if alerts.length > 0}
	<section aria-label="Alerts fired at the latest daily update">
		<ul class="divide-border border-border divide-y border-b">
			{#each alerts as alert (alert.id)}
				<li class="flex items-baseline gap-3 py-3 text-[0.9375rem]">
					<span class="ref-mark text-lg" aria-hidden="true">†</span>
					<p class="min-w-0">
						<a href="/securities/{alert.securityId}" class="font-bold hover:underline"
							>{alert.ticker}</a
						>
						closed at
						<span class="font-semibold">${formatMoney(alert.firedClose ?? '0')}</span>
						<span class="text-muted-foreground text-xs">{alert.currency}</span>,
						{alert.direction === 'at_or_above' ? 'at or above' : 'at or below'}
						your ${formatMoney(alert.shownPrice)}{alert.splitAdjusted ? ' (split-adjusted)' : ''} alert.
						<span class="text-muted-foreground">
							Fired {alert.firedDate ? formatLocalTimestamp(alert.firedDate) : ''} ·
							<a href="/alerts" class="underline">re-arm on Alerts</a>
						</span>
					</p>
				</li>
			{/each}
		</ul>
	</section>
{/if}
