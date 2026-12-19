import { dec, type Decimal } from '#lib/decimal.js';
import type { PriceHistory, PriceLine, TransactionMarker } from '#lib/security-page.js';
import { rangeStart } from '#lib/value-chart.js';

import { alertsForUser } from './alerts';
import { getDb } from './db/index';
import { priceQueries, securityQueries, splitQueries, transactionQueries } from './db/queries';
import { closeInTermsOf } from './holdings/derive';
import { realizedGainsForUser, valuationForUser } from './holdings/index';
import { lastOfEachWeek } from './holdings/value-history';
import { watchlistForUser } from './watchlist';

// The Security page: everything about one Security, held or not. Every price it shows (the
// latestClose, the chart, target and alert lines, buy and sell markers) is in today's share terms,
// so a Split is no cliff on the chart.

const chartNumber = (price: Decimal) => Number(price.round(4).toFixed(4));

/**
 * The Security's stored closes up to `today`, oldest first: `close` as traded, and `adjusted`, the
 * same price in today's share terms.
 */
export function closesForSecurity(securityId: string, today: string) {
	const splits = splitQueries.applied(getDb()).filter((s) => s.securityId === securityId);
	return priceQueries
		.closes(securityId)
		.filter((c) => c.date <= today)
		.map((c) => ({ ...c, adjusted: closeInTermsOf(c, today, splits) }));
}

/** The newest of `closesForSecurity` and its change from the one before; `null` with none. */
export function latestCloseOf(closes: ReturnType<typeof closesForSecurity>) {
	const latest = closes.at(-1);
	const previous = closes.at(-2);
	if (!latest) return null;
	return {
		date: latest.date,
		close: latest.adjusted.toString(),
		change: previous ? latest.adjusted.minus(previous.adjusted).toString() : null,
		changePct:
			previous && !previous.adjusted.eq(0)
				? latest.adjusted.div(previous.adjusted).minus(1).toString()
				: null
	};
}

/** The Security page's data for the user as of `today`, or `null` when there is no such Security. */
export async function securityPageForUser(userId: string, securityId: string, today: string) {
	const db = getDb();
	const security = securityQueries.findById(db, securityId);
	if (!security) return null;

	const splits = splitQueries.applied(db).filter((s) => s.securityId === securityId);
	const inTodaysTerms = (price: { date: string; close: string }) =>
		closeInTermsOf(price, today, splits);

	const closes = closesForSecurity(securityId, today);
	const latestClose = latestCloseOf(closes);

	const points = closes.map((c) => ({ date: c.date, close: chartNumber(c.adjusted) }));
	const yearAgo = rangeStart('1Y', today) ?? '';
	const chart: PriceHistory = {
		daily: points.filter((p) => p.date >= yearAgo),
		weekly: lastOfEachWeek(points)
	};

	const transactions = await transactionQueries.listForSecurity(userId, securityId);
	const markers: TransactionMarker[] = transactions
		.flatMap((t) =>
			t.type === 'buy' || t.type === 'sell'
				? [
						{
							date: t.date,
							type: t.type,
							quantity: t.quantity,
							price: chartNumber(inTodaysTerms({ date: t.date, close: t.price }))
						}
					]
				: []
		)
		.toReversed();

	const alerts = alertsForUser(userId, today).filter((a) => a.securityId === securityId);
	const watch = watchlistForUser(userId, today).find((w) => w.securityId === securityId) ?? null;
	const lines: PriceLine[] = [];
	if (watch?.targetPrice && watch.targetPriceDate) {
		const target = inTodaysTerms({ date: watch.targetPriceDate, close: watch.targetPrice });
		lines.push({ kind: 'target', price: chartNumber(target) });
	}
	for (const a of alerts) {
		if (a.state !== 'armed') continue;
		lines.push({ kind: 'alert', direction: a.direction, price: chartNumber(dec(a.shownPrice)) });
	}

	const realized = realizedGainsForUser(userId);
	const valuation = await valuationForUser(userId, today);

	return {
		security,
		latestClose,
		chart,
		lines,
		markers,
		holdings: valuation.rows.filter((r) => r.securityId === securityId),
		transactions: transactions.map((t) => ({
			...t,
			realizedNative: realized.get(t.id)?.native ?? null,
			realizedCad: realized.get(t.id)?.cad ?? null
		})),
		splits: splitQueries.shownForSecurity(securityId),
		alerts,
		watch
	};
}
