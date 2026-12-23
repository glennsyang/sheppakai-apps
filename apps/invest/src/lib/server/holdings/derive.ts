import { dec, type Decimal, QUANTITY_DP, ZERO } from '#lib/decimal.js';
import type { SecurityTransactionType } from '#lib/transactions.js';

// Holdings are never stored: every page derives them again, so an edit anywhere recomputes
// everything after it.

export type HoldingTransaction = {
	id: string;
	accountId: string;
	securityId: string;
	type: SecurityTransactionType;
	date: string;
	entryOrder: number;
	quantity: string;
	price: string;
	commission: string;
	amount: string;
	/** CAD per unit of the native currency, fixed on the Transaction (ADR 0001). */
	fxRate: string;
};

export type HoldingSplit = {
	securityId: string;
	exDate: string;
	numerator: string;
	denominator: string;
};

/** Divides by every Split with an ex-date after the close's date, up to and including `asOf`. */
export function closeInTermsOf(
	close: { date: string; close: string },
	asOf: string,
	splits: HoldingSplit[]
): Decimal {
	return splits
		.filter((s) => s.exDate > close.date && s.exDate <= asOf)
		.reduce((price, s) => price.times(s.denominator).div(s.numerator), dec(close.close));
}

export type Holding = {
	accountId: string;
	securityId: string;
	quantity: Decimal;
	costNative: Decimal;
	costCad: Decimal;
	averageCostNative: Decimal | null;
	averageCostCad: Decimal | null;
	/** Includes sells before a sell-out and re-buy. */
	realizedNative: Decimal;
	realizedCad: Decimal;
	dividendsNative: Decimal;
	dividendsCad: Decimal;
	/** Includes shares since sold: the Total return base. */
	boughtNative: Decimal;
	boughtCad: Decimal;
};

type RealizedGain = { native: Decimal; cad: Decimal };

export type BelowZero = { transaction: HoldingTransaction; held: Decimal };

type DeriveResult =
	| {
			ok: true;
			holdings: Holding[];
			realized: Map<string, RealizedGain>;
	  }
	| { ok: false; belowZero: BelowZero }
	| { ok: false; noPriorBuy: HoldingTransaction };

type RunningHolding = Omit<Holding, 'averageCostNative' | 'averageCostCad'>;

const key = (t: { accountId: string; securityId: string }) => `${t.accountId}\u0000${t.securityId}`;

function applyBuy(holding: RunningHolding, t: HoldingTransaction) {
	const amount = dec(t.quantity).times(t.price).plus(t.commission);
	holding.quantity = holding.quantity.plus(t.quantity);
	holding.costNative = holding.costNative.plus(amount);
	holding.costCad = holding.costCad.plus(amount.times(t.fxRate));
	holding.boughtNative = holding.boughtNative.plus(amount);
	holding.boughtCad = holding.boughtCad.plus(amount.times(t.fxRate));
}

function applySell(holding: RunningHolding, t: HoldingTransaction): RealizedGain {
	const quantity = dec(t.quantity);
	// Cost × (sold / held), not sold × a rounded average, keeps the average exact, and a sell-out
	// removes exactly the whole cost.
	const soldAll = quantity.eq(holding.quantity);
	const removedNative = soldAll
		? holding.costNative
		: holding.costNative.times(quantity).div(holding.quantity);
	const removedCad = soldAll
		? holding.costCad
		: holding.costCad.times(quantity).div(holding.quantity);

	const proceedsNative = quantity.times(t.price).minus(t.commission);
	const gain = {
		native: proceedsNative.minus(removedNative),
		cad: proceedsNative.times(t.fxRate).minus(removedCad)
	};

	holding.quantity = holding.quantity.minus(quantity);
	holding.costNative = holding.costNative.minus(removedNative);
	holding.costCad = holding.costCad.minus(removedCad);
	holding.realizedNative = holding.realizedNative.plus(gain.native);
	holding.realizedCad = holding.realizedCad.plus(gain.cad);
	return gain;
}

/** Rounded down: a broker can't hold a consolidation's leftover fraction. */
function applySplit(holding: RunningHolding, split: HoldingSplit) {
	holding.quantity = holding.quantity
		.times(split.numerator)
		.div(split.denominator)
		.round(QUANTITY_DP, 0);
}

function applyDividend(holding: RunningHolding, t: HoldingTransaction) {
	holding.dividendsNative = holding.dividendsNative.plus(t.amount);
	holding.dividendsCad = holding.dividendsCad.plus(dec(t.amount).times(t.fxRate));
}

function firstBuyDates(transactions: HoldingTransaction[]) {
	const dates = new Map<string, string>();
	for (const t of transactions) {
		const first = dates.get(key(t));
		if (t.type === 'buy' && (first === undefined || t.date < first)) dates.set(key(t), t.date);
	}
	return dates;
}

export function byDateThenEntry(a: HoldingTransaction, b: HoldingTransaction) {
	if (a.date !== b.date) return a.date < b.date ? -1 : 1;
	return a.entryOrder - b.entryOrder;
}

/**
 * A Split applies on its ex-date before that date's Transactions, which are already in post-split
 * shares.
 */
export function deriveHoldings(
	transactions: HoldingTransaction[],
	splits: HoldingSplit[]
): DeriveResult {
	const running = new Map<string, RunningHolding>();
	const realized = new Map<string, RealizedGain>();
	const firstBuy = firstBuyDates(transactions);
	const pendingSplits = splits.toSorted((a, b) =>
		a.exDate < b.exDate ? -1 : a.exDate > b.exDate ? 1 : 0
	);

	const splitUpTo = (date: string) => {
		while (pendingSplits.length > 0 && (pendingSplits[0]?.exDate ?? '') <= date) {
			const split = pendingSplits.shift();
			if (!split) break;
			for (const holding of running.values()) {
				if (holding.securityId === split.securityId) applySplit(holding, split);
			}
		}
	};

	for (const t of transactions.toSorted(byDateThenEntry)) {
		splitUpTo(t.date);
		let holding = running.get(key(t));
		if (!holding) {
			holding = {
				accountId: t.accountId,
				securityId: t.securityId,
				quantity: ZERO,
				costNative: ZERO,
				costCad: ZERO,
				realizedNative: ZERO,
				realizedCad: ZERO,
				dividendsNative: ZERO,
				dividendsCad: ZERO,
				boughtNative: ZERO,
				boughtCad: ZERO
			};
			running.set(key(t), holding);
		}
		if (t.type === 'buy') applyBuy(holding, t);
		else if (t.type === 'dividend') {
			const bought = firstBuy.get(key(t));
			if (bought === undefined || bought > t.date) return { ok: false, noPriorBuy: t };
			applyDividend(holding, t);
		} else if (dec(t.quantity).gt(holding.quantity)) {
			return { ok: false, belowZero: { transaction: t, held: holding.quantity } };
		} else realized.set(t.id, applySell(holding, t));
	}
	// Splits after the last Transaction still apply to what is held.
	splitUpTo('\uffff');

	const holdings = [...running.values()].map((p) => ({
		...p,
		averageCostNative: p.quantity.gt(0) ? p.costNative.div(p.quantity) : null,
		averageCostCad: p.quantity.gt(0) ? p.costCad.div(p.quantity) : null
	}));
	return { ok: true, holdings, realized };
}

/** The write guards keep stored rows valid, so a failure here throws. */
export function deriveStoredHoldings(transactions: HoldingTransaction[], splits: HoldingSplit[]) {
	const result = deriveHoldings(transactions, splits);
	if (!result.ok) throw new Error('Stored transactions fail the write guard');
	return result;
}
