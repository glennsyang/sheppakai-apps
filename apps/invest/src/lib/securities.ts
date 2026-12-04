// Markets, native currencies and Security types, shared by the schema, the Market data seam, the
// form schemas and the pages. A Security is `{ticker, market}` (ADR 0002).

export const MARKETS = ['TSX', 'US'] as const;
export type Market = (typeof MARKETS)[number];

export const CURRENCIES = ['CAD', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const SECURITY_TYPES = ['stock', 'etf'] as const;
type SecurityType = (typeof SECURITY_TYPES)[number];

export const SECURITY_TYPE_LABELS: Record<SecurityType, string> = { stock: 'Stock', etf: 'ETF' };

/** A Security's natural key. */
export type SecurityKey = { ticker: string; market: Market };

/** A Security as search finds it and as picking one stores it. */
export type SecurityValues = SecurityKey & {
	name: string;
	type: SecurityType;
	currency: Currency;
	isin: string | null;
};

/** A stored Security. */
export type Security = SecurityValues & { id: string };
