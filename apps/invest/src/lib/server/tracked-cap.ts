import {
	deriveStoredHoldings,
	type HoldingSplit,
	type HoldingTransaction
} from './holdings/derive';

type TrackedCapResult = { ok: true } | { ok: false; reason: string };

/**
 * A change that adds nothing new is never refused, so being over the cap (after `max` is lowered)
 * never blocks selling, editing or deleting.
 */
export function checkTrackedCap({
	before,
	after,
	max
}: {
	before: ReadonlySet<string>;
	after: ReadonlySet<string>;
	max: number;
}): TrackedCapResult {
	const addsOne = [...after].some((id) => !before.has(id));
	if (!addsOne || after.size <= max) return { ok: true };
	return {
		ok: false,
		reason:
			`You already track ${max} securities, the most the Daily update can fetch each day. ` +
			'Sell out of one (or take it off the watchlist and its alerts) before adding another.'
	};
}

export function heldSecurityIds(
	transactions: HoldingTransaction[],
	splits: HoldingSplit[]
): Set<string> {
	const result = deriveStoredHoldings(transactions, splits);
	return new Set(result.holdings.filter((h) => h.quantity.gt(0)).map((h) => h.securityId));
}
