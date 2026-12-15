import { dec, type Decimal, QUANTITY_DP, ZERO } from '#lib/decimal.js';
import type { SecurityTransactionType } from '#lib/transactions.js';

// Transactions → Holdings. Never stored: every page that shows a Holding derives it again, so an
// edit or delete anywhere recomputes everything after it.

/**
 * What the derivation needs from a stored Buy, Sell or Dividend; amounts are decimal strings. Cash
 * transactions never enter Holdings.
 */
export type HoldingTransaction = {
	id: string;
	accountId: string;
	securityId: string;
	type: SecurityTransactionType;
	/** `YYYY-MM-DD`. */
	date: string;
	/** Breaks ties between Transactions on the same date: lower was entered first. */
	entryOrder: number;
	quantity: string;
	price: string;
	commission: string;
	/** A Dividend's net amount received (native, total); zero on a Buy or Sell. */
	amount: string;
	/** CAD per unit of the Security's native currency, fixed on the Transaction (ADR 0001). */
	fxRate: string;
};

/**
 * An applied Split of a Security (glossary **Split**): from `exDate`, `numerator` new shares for
 * every `denominator` old ones; both decimal strings.
 */
export type HoldingSplit = {
	securityId: string;
	/** `YYYY-MM-DD`. */
	exDate: string;
	numerator: string;
	denominator: string;
};

/**
 * A close in the share terms of `asOf`: divided by the ratio of every Split of its Security with
 * an ex-date after the close's date, up to and including `asOf`. `splits` are that Security's.
 */
export function closeInTermsOf(
	close: { date: string; close: string },
	asOf: string,
	splits: HoldingSplit[]
): Decimal {
	return splits
		.filter((s) => s.exDate > close.date && s.exDate <= asOf)
		.reduce((price, s) => price.times(s.denominator).div(s.numerator), dec(close.close));
}

/** One Security in one Account. Average cost is `null` while nothing is held. */
export type Holding = {
	accountId: string;
	securityId: string;
	quantity: Decimal;
	costNative: Decimal;
	costCad: Decimal;
	averageCostNative: Decimal | null;
	averageCostCad: Decimal | null;
	/** Realized gain of every sell so far, including sells before a sell-out and re-buy. */
	realizedNative: Decimal;
	realizedCad: Decimal;
	/** Net dividends received so far (withholding tax is not counted), a Total return input. */
	dividendsNative: Decimal;
	dividendsCad: Decimal;
	/** What every buy cost, shares since sold included: the Total return base. */
	boughtNative: Decimal;
	boughtCad: Decimal;
};

/** A sell's realized gain: proceeds after commission minus the average cost of the shares sold. */
type RealizedGain = { native: Decimal; cad: Decimal };

/** The first sell, in date order, that sells more than was held at that point. */
export type BelowZero = { transaction: HoldingTransaction; held: Decimal };

type DeriveResult =
	| {
			ok: true;
			holdings: Holding[];
			/** Realized gain of each sell, by Transaction id. */
			realized: Map<string, RealizedGain>;
	  }
	| { ok: false; belowZero: BelowZero }
	/** The first Dividend, in date order, with no Buy on or before its date in its Account. */
	| { ok: false; noPriorBuy: HoldingTransaction };

/** A Holding while the timeline is being applied, before its averages are worked out. */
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
	// Removing cost × (sold / held) rather than sold × a rounded average keeps the average exact,
	// and a sell-out removes exactly the whole cost, so a re-buy starts its average fresh.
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

/**
 * Quantity × ratio, kept to 6 dp and rounded down (a consolidation fraction a broker can't hold
 * more of); cost is unchanged, so the average cost is divided by the ratio.
 */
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

/** The date of the first Buy of each Account and Security. */
function firstBuyDates(transactions: HoldingTransaction[]) {
	const dates = new Map<string, string>();
	for (const t of transactions) {
		const first = dates.get(key(t));
		if (t.type === 'buy' && (first === undefined || t.date < first)) dates.set(key(t), t.date);
	}
	return dates;
}

/** Date order, then entry order for Transactions on the same date. */
export function byDateThenEntry(a: HoldingTransaction, b: HoldingTransaction) {
	if (a.date !== b.date) return a.date < b.date ? -1 : 1;
	return a.entryOrder - b.entryOrder;
}

/**
 * Derives every Holding from `transactions` and `splits` (each in any order), applying them in
 * date order then entry order. A Split applies on its ex-date before that date's Transactions,
 * which are already in post-split shares, to every Holding of its Security. Fails at the first sell
 * that would take a holding below zero at that point (splits included), or at the first Dividend
 * with no Buy of its Security in its Account on or before its date (the quantity held then is not
 * checked).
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

	/** Applies every Split with an ex-date on or before `date` not applied yet. */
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

/**
 * `deriveHoldings` for Transactions and Splits already stored, which the write guards keep at or above zero
 * and with a Buy before every Dividend; throws if they somehow aren't.
 */
export function deriveStoredHoldings(transactions: HoldingTransaction[], splits: HoldingSplit[]) {
	const result = deriveHoldings(transactions, splits);
	if (!result.ok) throw new Error('Stored transactions fail the write guard');
	return result;
}
