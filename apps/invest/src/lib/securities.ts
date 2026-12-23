export const MARKETS = ['TSX', 'US'] as const;
export type Market = (typeof MARKETS)[number];

export const CURRENCIES = ['CAD', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const SECURITY_TYPES = ['stock', 'etf'] as const;
type SecurityType = (typeof SECURITY_TYPES)[number];

export const SECURITY_TYPE_LABELS: Record<SecurityType, string> = { stock: 'Stock', etf: 'ETF' };

export type SecurityKey = { ticker: string; market: Market };

export type SecurityValues = SecurityKey & {
	name: string;
	type: SecurityType;
	currency: Currency;
	isin: string | null;
};

export type Security = SecurityValues & { id: string };
