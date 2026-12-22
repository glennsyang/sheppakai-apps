import { dec, PRICE_DP } from '#lib/decimal.js';

import { getDb } from '../db/index';
import { splitQueries } from '../db/queries';
import { closeInTermsOf } from '../holdings/derive';
import { cashTotalForUser, valuationForUser } from '../holdings/index';
import { closesForSecurity } from '../security-page';
import type { WatchlistRow } from '../watchlist';
import { changeFrom, priceStats } from './price-stats';
import type { AnalystRequest } from './types';

/** Saved with each AI analysis. Raise it whenever what the analyst is sent or told changes. */
const PROMPT_VERSION = 2;

const CAD_DP = 2;
const cents = (value: string) => dec(value).round(CAD_DP).toString();

/** What the analyst is asked about one of the user's Watchlist entries, as of `today`. */
export async function analystRequest(
	userId: string,
	entry: WatchlistRow,
	today: string
): Promise<AnalystRequest> {
	const splits = splitQueries.applied(getDb()).filter((s) => s.securityId === entry.securityId);
	// Today's share terms, not the latest close's as the Watchlist tab shows them: Holdings'
	// quantities and average costs already count a Split since that close.
	const inTodaysTerms = (close: string | null, date: string | null) =>
		close === null || date === null
			? null
			: closeInTermsOf({ date, close }, today, splits).round(PRICE_DP);

	const closes = closesForSecurity(entry.securityId, today);
	const latest = closes.at(-1);
	const close = latest?.adjusted.round(PRICE_DP) ?? null;
	const target = inTodaysTerms(entry.targetPrice, entry.targetPriceDate);
	const baseline = inTodaysTerms(entry.baselineClose, entry.baselineDate);

	const { rows, portfolio } = await valuationForUser(userId, today);
	const portfolioCad = portfolio.valueCad === null ? null : dec(portfolio.valueCad);
	const cash = cashTotalForUser(userId);

	return {
		ticker: entry.ticker,
		market: entry.market,
		name: entry.name,
		currency: entry.currency,
		today,
		close: close?.toString() ?? null,
		closeDate: latest?.date ?? null,
		targetPrice: target?.toString() ?? null,
		targetPriceDate: entry.targetPriceDate,
		baselineClose: baseline?.toString() ?? null,
		baselineDate: entry.baselineDate,
		changeSinceAdded: baseline && close ? changeFrom(baseline, close) : null,
		targetDistance: target && close ? changeFrom(close, target) : null,
		priceStats: priceStats(closes, today),
		note: entry.note,
		holdings: rows.map((r) => ({
			ticker: r.ticker,
			market: r.market,
			valueCad: r.valueCad === null ? null : cents(r.valueCad),
			portfolioShare:
				r.valueCad === null || !portfolioCad?.gt(0)
					? null
					: dec(r.valueCad).div(portfolioCad).round(4).toString()
		})),
		ownHoldings: rows
			.filter((r) => r.securityId === entry.securityId)
			.map((r) => ({
				quantity: r.quantity,
				averageCost:
					r.averageCostNative === null ? null : dec(r.averageCostNative).round(PRICE_DP).toString(),
				valueCad: r.valueCad === null ? null : cents(r.valueCad)
			})),
		cash: cash && {
			totalCad: cents(cash.totalCad),
			accountsNotCounted: cash.awaitingUsdCad + cash.uncountable
		},
		promptVersion: PROMPT_VERSION
	};
}
