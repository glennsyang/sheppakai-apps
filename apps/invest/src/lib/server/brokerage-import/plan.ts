import { AMOUNT_DP, dec, PRICE_DP, QUANTITY_DP } from '#lib/decimal.js';
import type { Currency, Market } from '#lib/securities.js';
import type { TransactionValues } from '#lib/transactions.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import { deriveHoldings, type HoldingSplit, type HoldingTransaction } from '../holdings/derive';
import { checkTrackedCap, heldSecurityIds } from '../tracked-cap';

// Brokerage import, step one (glossary **Brokerage import**): a Wealthsimple activity export's
// text and a snapshot of what's recorded in, a preview of every row out. Pure: nothing is read or
// written here, so `applyImport` can run it again inside its database transaction.
//
// Rows: `Trade` / `BUY` → Buy, `Dividend` → Dividend (net cash amount, dated by the effective
// date). Symbols lose `.TO` and match `{ticker, market}` with CAD → TSX, USD → US (ADR 0002).
// A row exactly matching a recorded Transaction (Account, date, type, Security, quantity and cash
// amount) is already recorded; failing that, one with the same Account, Security, type and cash
// amount dated within 3 days is a near match, skipped unless the user keeps it. One recorded
// Transaction stands for one row only, exact matches first.
//
// Rule flags: the kept rows are checked in import order against the recorded Transactions with
// the write guard's rules (below zero, a Dividend with no prior Buy, the Tracked securities cap).
// A row that breaks one is flagged with why and left out of the checks of the rows after it, so
// each flag names its own row. The user skips it (or what it depends on) before confirming.

/** Days either side of a recorded Transaction's date that make a row a near match. */
const NEAR_DAYS = 3;

/** A recorded Buy, Sell or Dividend: every user's, as duplicate matching and the guards need. */
type RecordedTransaction = HoldingTransaction;

/** A Wealthsimple account id and the Account its rows go into. */
type AccountLink = { externalAccountId: string; accountId: string };

/**
 * What's recorded, as the plan needs it. `links` are the stored ones; `chosen` are picked in the
 * preview for accounts with no stored link, and are only stored once an import is confirmed.
 */
export type ImportSnapshot = {
	links: AccountLink[];
	chosen?: AccountLink[];
	/** Securities picked in the preview for symbols that match none, applied to all their rows. */
	securityChoices?: SecurityChoice[];
	/** The user's keep / skip choice for a new or near-match row, by line; others keep defaults. */
	decisions?: RowDecision[];
	accounts: { id: string; name: string }[];
	securities: { id: string; ticker: string; market: Market; currency: Currency }[];
	transactions: RecordedTransaction[];
	splits: HoldingSplit[];
	trackedApartFromHoldings: string[];
	maxTracked: number;
};

/** The Security picked for every row of an export symbol (as the export spells it). */
export type SecurityChoice = { symbol: string; securityId: string };

/**
 * Keep (import) or skip a row the plan would add, as chosen while the row had `status`: a choice
 * made for a new row never keeps one that has since become a near match, or the reverse.
 */
export type RowDecision = { line: number; keep: boolean; status: 'new' | 'near' };

/**
 * A Wealthsimple account with rows to import, and the Account they go into (`null` until one is
 * chosen). `linked` when that comes from a stored link rather than a choice in this preview.
 */
type ExportAccount = {
	externalAccountId: string;
	name: string;
	accountId: string | null;
	linked: boolean;
};

/** A row to add: a Transaction's values, with its Account still `null` while unlinked. */
type ImportValues = Omit<TransactionValues, 'accountId' | 'securityId' | 'type'> & {
	type: 'buy' | 'dividend';
	accountId: string | null;
	externalAccountId: string;
	securityId: string;
};

type RowBase = {
	/** The row's line in the file (the header is line 1). */
	line: number;
	date: string;
	symbol: string;
	description: string;
};

/**
 * A row that may be added: `keep` says whether it will be; `flag` says which rule it breaks (only
 * ever on a kept row of a linked account).
 */
type Addable = { values: ImportValues; keep: boolean; flag: string | null };

export type PlanRow =
	| (RowBase & Addable & { status: 'new' })
	/** Possibly recorded: a recorded Transaction on `nearDate` is close to it. Skipped by default. */
	| (RowBase & Addable & { status: 'near'; nearDate: string })
	| (RowBase & { status: 'recorded' })
	/** No Security matches its symbol: one picked in the preview imports it, else it's skipped. */
	| (RowBase & { status: 'needsSecurity'; reason: string })
	| (RowBase & { status: 'skipped'; reason: string });

/** `picks`: the Security choices the plan applied (a choice it refused isn't listed). */
export type ImportPlan = { accounts: ExportAccount[]; rows: PlanRow[]; picks: SecurityChoice[] };

const COLUMNS = [
	'effective_date',
	'account_id',
	'account_name',
	'activity_type',
	'activity_sub_type',
	'description',
	'symbol',
	'currency',
	'quantity',
	'unit_price',
	'commission',
	'net_cash_amount'
] as const;
type Column = (typeof COLUMNS)[number];
type ExportRow = Record<Column, string>;

const NOT_AN_EXPORT =
	"That isn't a Wealthsimple activity export. Download one from Wealthsimple's Activity page " +
	'(Export as CSV) and upload that.';

/** RFC 4180 CSV: quoted fields may hold commas, newlines and doubled quotes. */
function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;
	const src = text.replace(/^﻿/, '');
	for (let i = 0; i < src.length; i++) {
		const c = src[i];
		if (quoted) {
			if (c === '"' && src[i + 1] === '"') {
				field += '"';
				i++;
			} else if (c === '"') quoted = false;
			else field += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') {
			row.push(field);
			field = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && src[i + 1] === '\n') i++;
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else field += c;
	}
	if (field !== '' || row.length > 0) {
		row.push(field);
		rows.push(row);
	}
	// Blank lines (a trailing newline) carry nothing.
	return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

/**
 * A decimal from the export, canonical, rounded to `dp` places; `null` if it isn't one or is
 * negative (a reversal or correction, never a Buy or Dividend). `unsigned` takes the size of a
 * figure whose sign Wealthsimple doesn't fix (commission).
 */
function decimal(
	value: string,
	dp: number,
	{ allowBlank = false, unsigned = false } = {}
): string | null {
	const trimmed = value.trim();
	if (trimmed === '') return allowBlank ? '0' : null;
	if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) return null;
	const parsed = dec(trimmed);
	if (parsed.lt(0) && !unsigned) return null;
	return parsed.abs().round(dp).toString();
}

type Matchable = Pick<
	RecordedTransaction,
	'accountId' | 'securityId' | 'type' | 'date' | 'quantity' | 'price' | 'commission' | 'amount'
>;

/** Account, type, Security and cash amount: what a near match shares. */
function nearKey(t: Matchable): string {
	const cash =
		t.type === 'dividend' ? dec(t.amount) : dec(t.quantity).times(t.price).plus(t.commission);
	return [t.accountId, t.type, t.securityId, cash.toString()].join('\u0000');
}

/** The fingerprint of a Buy, Sell or Dividend: Account, date, type, Security, quantity, cash. */
function fingerprint(t: Matchable): string {
	return [nearKey(t), t.date, dec(t.quantity).toString()].join('\u0000');
}

const DAY_MS = 86_400_000;
const daysApart = (a: string, b: string) =>
	Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;

const MARKET_BY_CURRENCY: Record<Currency, Market> = { CAD: 'TSX', USD: 'US' };

const symbolKey = (symbol: string) => symbol.trim().toUpperCase();

/** The row as a Buy or Dividend, or why it's skipped or needs a Security. */
function toValues(
	row: ExportRow,
	snapshot: ImportSnapshot,
	accountId: string | null,
	picked: (pick: SecurityChoice) => void
): ImportValues | { reason: string } | { needsSecurity: string } {
	const kind =
		row.activity_type === 'Dividend'
			? 'dividend'
			: row.activity_type === 'Trade' && row.activity_sub_type === 'BUY'
				? 'buy'
				: null;
	if (kind === null) {
		const what = [row.activity_type, row.activity_sub_type].filter((s) => s && s !== '-');
		return { reason: `${what.join(' ') || 'This row type'} rows aren't imported yet.` };
	}
	if (row.currency !== 'CAD' && row.currency !== 'USD') {
		return { reason: `Rows in ${row.currency || 'no currency'} can't be imported.` };
	}
	// USD rows need an FX rate (ADR 0001); they come with Sells and cash moves.
	if (row.currency === 'USD') return { reason: "USD rows aren't imported yet." };

	const ticker = row.symbol.trim().replace(/\.TO$/i, '').toUpperCase();
	const market = MARKET_BY_CURRENCY[row.currency];
	const security =
		snapshot.securities.find((s) => s.ticker === ticker && s.market === market) ??
		pickedSecurity(row, snapshot, picked);
	if (!security) {
		return {
			needsSecurity:
				`There's no security ${ticker} on ${market}. Pick the security these rows are, or ` +
				"they're skipped."
		};
	}
	if ('needsSecurity' in security) return security;

	const date = row.effective_date.trim();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { reason: "Its date can't be read." };

	const common = {
		date,
		accountId,
		externalAccountId: row.account_id,
		securityId: security.id,
		withholdingTax: '0',
		fxRate: '1',
		note: null
	};
	if (kind === 'dividend') {
		const amount = decimal(row.net_cash_amount, AMOUNT_DP);
		if (amount === null || !dec(amount).gt(0)) return { reason: "Its amount can't be read." };
		return { ...common, type: 'dividend', quantity: '0', price: '0', commission: '0', amount };
	}
	const quantity = decimal(row.quantity, QUANTITY_DP);
	const price = decimal(row.unit_price, PRICE_DP);
	const commission = decimal(row.commission, PRICE_DP, { allowBlank: true, unsigned: true });
	if (quantity === null || price === null || commission === null || !dec(quantity).gt(0)) {
		return { reason: "Its quantity or price can't be read." };
	}
	return { ...common, type: 'buy', quantity, price, commission, amount: '0' };
}

/**
 * The Security picked for the row's symbol, if it's in the row's currency; else why not, or
 * `undefined` with no pick.
 */
function pickedSecurity(
	row: ExportRow,
	snapshot: ImportSnapshot,
	picked: (pick: SecurityChoice) => void
): ImportSnapshot['securities'][number] | { needsSecurity: string } | undefined {
	const choice = snapshot.securityChoices?.find(
		(c) => symbolKey(c.symbol) === symbolKey(row.symbol)
	);
	const security = snapshot.securities.find((s) => s.id === choice?.securityId);
	if (!choice || !security) return undefined;
	if (security.currency !== row.currency) {
		return {
			needsSecurity:
				`${security.ticker} (${security.market}) is priced in ${security.currency}, but these ` +
				`rows are in ${row.currency}. Pick a security priced in ${row.currency}.`
		};
	}
	picked(choice);
	return security;
}

type AddedRow = Extract<PlanRow, { status: 'new' | 'near' }>;

/** A row the import would add if kept: new, or a near match. */
const isAddedRow = (row: PlanRow): row is AddedRow => row.status === 'new' || row.status === 'near';

/**
 * The kept rows of linked accounts as Transactions, in import order: date, then file order, each
 * entered after everything already recorded on its date.
 */
export function importedTransactions(
	rows: PlanRow[]
): { row: AddedRow; transaction: HoldingTransaction }[] {
	const kept = rows
		.filter(isAddedRow)
		.flatMap((row) => {
			const { accountId } = row.values;
			return row.keep && accountId !== null ? [{ row, accountId }] : [];
		})
		.toSorted(
			(a, b) => a.row.values.date.localeCompare(b.row.values.date) || a.row.line - b.row.line
		);
	return kept.map(({ row, accountId }, i) => ({
		row,
		transaction: {
			id: `\u0000import${row.line}`,
			accountId,
			securityId: row.values.securityId,
			type: row.values.type,
			date: row.values.date,
			entryOrder: Number.MAX_SAFE_INTEGER - kept.length + i,
			quantity: row.values.quantity,
			price: row.values.price,
			commission: row.values.commission,
			amount: row.values.amount,
			fxRate: row.values.fxRate
		}
	}));
}

/** Sets `flag` on each kept row that breaks a write guard rule, checked in import order. */
function flagRuleBreaks(rows: PlanRow[], snapshot: ImportSnapshot) {
	const { transactions, splits, maxTracked } = snapshot;
	const ticker = (id: string) => snapshot.securities.find((s) => s.id === id)?.ticker ?? 'security';
	const account = (id: string) =>
		snapshot.accounts.find((a) => a.id === id)?.name ?? 'that account';

	const others = new Set(snapshot.trackedApartFromHoldings);
	const trackedBefore = new Set([...heldSecurityIds(transactions, splits), ...others]);
	const tracked = new Set(trackedBefore);
	const accepted = [...transactions];

	for (const { row, transaction: t } of importedTransactions(rows)) {
		const holding = [...accepted, t].filter(
			(a) => a.accountId === t.accountId && a.securityId === t.securityId
		);
		const derived = deriveHoldings(holding, splits);
		if ('noPriorBuy' in derived) {
			row.flag =
				`There's no buy of ${ticker(t.securityId)} in ${account(t.accountId)} on or before ` +
				`${formatLocalTimestamp(t.date)}, the date of this dividend. Skip it, or keep the buy ` +
				'before it.';
			continue;
		}
		if ('belowZero' in derived) {
			const { transaction: sell, held: then } = derived.belowZero;
			row.flag =
				`That would take your ${ticker(t.securityId)} holding in ${account(t.accountId)} below ` +
				`zero: the sell of ${sell.quantity} on ${formatLocalTimestamp(sell.date)} is more ` +
				`than the ${then.toString()} held then.`;
			continue;
		}
		if (t.type === 'buy' && !tracked.has(t.securityId)) {
			const after = new Set([...tracked, t.securityId]);
			const cap = checkTrackedCap({ before: trackedBefore, after, max: maxTracked });
			if (!cap.ok) {
				row.flag = cap.reason;
				continue;
			}
			tracked.add(t.securityId);
		}
		accepted.push(t);
	}
}

/** The preview of a Wealthsimple activity export against what's recorded, or why it can't be read. */
export function planImport(text: string, snapshot: ImportSnapshot): ImportPlan | { error: string } {
	const [header, ...body] = parseCsv(text);
	const index = new Map((header ?? []).map((name, i) => [name.trim(), i]));
	if (!COLUMNS.every((c) => index.has(c))) return { error: NOT_AN_EXPORT };
	if (body.length === 0) return { error: 'That export has no activity in it.' };

	const rows = body.map((cells) =>
		Object.fromEntries(COLUMNS.map((c) => [c, (cells[index.get(c) ?? -1] ?? '').trim()]))
	) as ExportRow[];

	const mine = new Set(snapshot.accounts.map((a) => a.id));
	const linkFor = (links: AccountLink[] | undefined, externalAccountId: string) =>
		links?.find((l) => l.externalAccountId === externalAccountId && mine.has(l.accountId))
			?.accountId;
	const accounts: ExportAccount[] = [];
	for (const row of rows) {
		if (accounts.some((a) => a.externalAccountId === row.account_id)) continue;
		const stored = linkFor(snapshot.links, row.account_id);
		accounts.push({
			externalAccountId: row.account_id,
			name: row.account_name,
			accountId: stored ?? linkFor(snapshot.chosen, row.account_id) ?? null,
			linked: stored !== undefined
		});
	}

	const picks: SecurityChoice[] = [];
	const pick = (choice: SecurityChoice) => {
		if (!picks.some((p) => p.symbol === choice.symbol)) picks.push(choice);
	};
	const classified = rows.map((row, i) => {
		const base = {
			line: i + 2,
			date: row.effective_date,
			symbol: row.symbol,
			description: row.description
		};
		const accountId = accounts.find((a) => a.externalAccountId === row.account_id)?.accountId;
		return { base, values: toValues(row, snapshot, accountId ?? null, pick) };
	});

	// Recorded Transactions not yet standing for a row, by fingerprint and by near key.
	const unused = new Set(snapshot.transactions.map((_, i) => i));
	const byFingerprint = new Map<string, number[]>();
	const byNearKey = new Map<string, number[]>();
	snapshot.transactions.forEach((t, i) => {
		const add = (map: Map<string, number[]>, key: string) =>
			map.set(key, [...(map.get(key) ?? []), i]);
		add(byFingerprint, fingerprint(t));
		add(byNearKey, nearKey(t));
	});
	const isValues = (v: (typeof classified)[number]['values']): v is ImportValues =>
		!('reason' in v) && !('needsSecurity' in v);
	const linked = (v: ImportValues): (ImportValues & { accountId: string }) | null =>
		v.accountId === null ? null : { ...v, accountId: v.accountId };

	// Exact matches first, so a near match never takes a Transaction an exact one needs.
	const exact = classified.map(({ values }) => {
		const v = isValues(values) ? linked(values) : null;
		if (!v) return false;
		const hit = byFingerprint.get(fingerprint(v))?.find((i) => unused.has(i));
		if (hit === undefined) return false;
		unused.delete(hit);
		return true;
	});
	// Near matches closest first (then file order), so a row never loses its recorded Transaction
	// to an earlier row further from it.
	const pairs = classified.flatMap(({ values }, r) => {
		const v = isValues(values) && !exact[r] ? linked(values) : null;
		if (!v) return [];
		return (byNearKey.get(nearKey(v)) ?? []).flatMap((i) => {
			const days = daysApart(snapshot.transactions[i].date, v.date);
			return unused.has(i) && days <= NEAR_DAYS ? [{ r, i, days }] : [];
		});
	});
	const near = classified.map((): string | null => null);
	for (const { r, i } of pairs.toSorted((a, b) => a.days - b.days || a.r - b.r)) {
		if (near[r] !== null || !unused.has(i)) continue;
		unused.delete(i);
		near[r] = snapshot.transactions[i].date;
	}

	const decided = (line: number, status: RowDecision['status']) =>
		snapshot.decisions?.find((d) => d.line === line && d.status === status)?.keep;
	const planned = classified.map(({ base, values }, r): PlanRow => {
		if ('reason' in values) return { ...base, status: 'skipped', reason: values.reason };
		if ('needsSecurity' in values) {
			return { ...base, status: 'needsSecurity', reason: values.needsSecurity };
		}
		if (exact[r]) return { ...base, status: 'recorded' };
		const nearDate = near[r];
		if (nearDate !== null) {
			const keep = decided(base.line, 'near') ?? false;
			return { ...base, status: 'near', nearDate, values, keep, flag: null };
		}
		return { ...base, status: 'new', values, keep: decided(base.line, 'new') ?? true, flag: null };
	});
	flagRuleBreaks(planned, snapshot);

	// An account whose rows are all skipped or still need a Security needs no link: nothing of it
	// is imported. (A recorded row always has its account linked.)
	const importing = new Set(
		planned.flatMap((r, i) =>
			isAddedRow(r) || r.status === 'recorded' ? [rows[i].account_id] : []
		)
	);
	return {
		accounts: accounts.filter((a) => importing.has(a.externalAccountId)),
		rows: planned,
		picks
	};
}
