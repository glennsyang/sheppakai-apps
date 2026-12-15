import { AMOUNT_DP, dec, PRICE_DP, QUANTITY_DP } from '#lib/decimal.js';
import type { Currency, Market } from '#lib/securities.js';
import type { SecurityTransactionType, TransactionValues } from '#lib/transactions.js';

// Brokerage import, step one (glossary **Brokerage import**): a Wealthsimple activity export's
// text and a snapshot of what's recorded in, a preview of every row out. Pure: nothing is read or
// written here, so `applyImport` can run it again inside its database transaction.
//
// Rows: `Trade` / `BUY` → Buy, `Dividend` → Dividend (net cash amount, dated by the effective
// date). Symbols lose `.TO` and match `{ticker, market}` with CAD → TSX, USD → US (ADR 0002).
// A row exactly matching a recorded Transaction (Account, date, type, Security, quantity and cash
// amount) is already recorded; one recorded Transaction stands for one row only.

/** A recorded Buy, Sell or Dividend as duplicate matching needs it. */
type RecordedTransaction = {
	accountId: string;
	securityId: string;
	type: SecurityTransactionType;
	date: string;
	quantity: string;
	price: string;
	commission: string;
	amount: string;
};

/** A Wealthsimple account id and the Account its rows go into. */
type AccountLink = { externalAccountId: string; accountId: string };

/**
 * What's recorded, as the plan needs it. `links` are the stored ones; `chosen` are picked in the
 * preview for accounts with no stored link, and are only stored once an import is confirmed.
 */
export type ImportSnapshot = {
	links: AccountLink[];
	chosen?: AccountLink[];
	accounts: { id: string; name: string }[];
	securities: { id: string; ticker: string; market: Market; currency: Currency }[];
	transactions: RecordedTransaction[];
};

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

export type PlanRow =
	| (RowBase & { status: 'new'; values: ImportValues })
	| (RowBase & { status: 'recorded' })
	| (RowBase & { status: 'skipped'; reason: string });

export type ImportPlan = { accounts: ExportAccount[]; rows: PlanRow[] };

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

/** The fingerprint of a Buy, Sell or Dividend: Account, date, type, Security, quantity, cash. */
function fingerprint(t: RecordedTransaction | (ImportValues & { accountId: string })): string {
	const cash =
		t.type === 'dividend' ? dec(t.amount) : dec(t.quantity).times(t.price).plus(t.commission);
	return [
		t.accountId,
		t.date,
		t.type,
		t.securityId,
		dec(t.quantity).toString(),
		cash.toString()
	].join('\u0000');
}

const MARKET_BY_CURRENCY: Record<Currency, Market> = { CAD: 'TSX', USD: 'US' };

/** The row as a Buy or Dividend, or why it's skipped. */
function toValues(
	row: ExportRow,
	snapshot: ImportSnapshot,
	accountId: string | null
): ImportValues | { reason: string } {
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
	const security = snapshot.securities.find((s) => s.ticker === ticker && s.market === market);
	if (!security) {
		return {
			reason: `There's no security ${ticker} on ${market}. Add it (pick it anywhere) and import again.`
		};
	}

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

	// How many recorded Transactions share each fingerprint, used up one row at a time.
	const recorded = new Map<string, number>();
	for (const t of snapshot.transactions) {
		const key = fingerprint(t);
		recorded.set(key, (recorded.get(key) ?? 0) + 1);
	}

	const planned = rows.map((row, i): PlanRow => {
		const base = {
			line: i + 2,
			date: row.effective_date,
			symbol: row.symbol,
			description: row.description
		};
		const accountId = accounts.find((a) => a.externalAccountId === row.account_id)?.accountId;
		const values = toValues(row, snapshot, accountId ?? null);
		if ('reason' in values) return { ...base, status: 'skipped', reason: values.reason };

		if (values.accountId !== null) {
			const key = fingerprint({ ...values, accountId: values.accountId });
			const left = recorded.get(key) ?? 0;
			if (left > 0) {
				recorded.set(key, left - 1);
				return { ...base, status: 'recorded' };
			}
		}
		return { ...base, status: 'new', values };
	});

	// An account whose rows are all skipped needs no link: nothing of it is imported.
	const importing = new Set(
		planned.flatMap((r, i) => (r.status === 'skipped' ? [] : [rows[i].account_id]))
	);
	return { accounts: accounts.filter((a) => importing.has(a.externalAccountId)), rows: planned };
}
