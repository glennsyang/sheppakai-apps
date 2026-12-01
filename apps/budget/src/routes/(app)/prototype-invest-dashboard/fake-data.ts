// PROTOTYPE (wayfinder #452, Dashboard and holdings view). Throwaway fake data, never merge to main.

export type Currency = 'CAD' | 'USD';
export type Market = 'TSX' | 'US';

export const fx = { date: '2026-11-30', usdCad: 1.385, prevUsdCad: 1.379 };
export const latestUpdate = { ranAt: '2026-11-30 18:05', closeDate: '2026-11-30' };

export type Account = { id: string; name: string; type: string; baseCurrency: Currency };

export const accounts: Account[] = [
	{ id: 'tfsa', name: 'Wealthsimple TFSA', type: 'TFSA', baseCurrency: 'CAD' },
	{ id: 'rrsp', name: 'Questrade RRSP', type: 'RRSP', baseCurrency: 'CAD' },
	{ id: 'nonreg', name: 'Questrade Margin', type: 'Non-registered', baseCurrency: 'CAD' },
	{ id: 'usd', name: 'IBKR USD', type: 'US brokerage', baseCurrency: 'USD' }
];

type RawHolding = {
	accountId: string;
	ticker: string;
	market: Market;
	name: string;
	quantity: number;
	costNative: number;
	costCad: number;
	close: number;
	prevClose: number;
	closeDate: string;
	realizedNative: number;
	realizedCad: number;
	dividendsNative: number;
	dividendsCad: number;
	armedAlert: boolean;
};

const raw: RawHolding[] = [
	{ accountId: 'tfsa', ticker: 'XEQT', market: 'TSX', name: 'iShares Core Equity ETF', quantity: 820, costNative: 24_150, costCad: 24_150, close: 34.12, prevClose: 33.98, closeDate: '2026-11-30', realizedNative: 0, realizedCad: 0, dividendsNative: 812.4, dividendsCad: 812.4, armedAlert: false },
	{ accountId: 'tfsa', ticker: 'ENB', market: 'TSX', name: 'Enbridge Inc.', quantity: 150, costNative: 7_420, costCad: 7_420, close: 61.84, prevClose: 62.4, closeDate: '2026-11-30', realizedNative: 0, realizedCad: 0, dividendsNative: 1_118.25, dividendsCad: 1_118.25, armedAlert: true },
	{ accountId: 'tfsa', ticker: 'SHOP', market: 'TSX', name: 'Shopify Inc.', quantity: 40, costNative: 4_310, costCad: 4_310, close: 188.2, prevClose: 181.05, closeDate: '2026-11-30', realizedNative: 640, realizedCad: 640, dividendsNative: 0, dividendsCad: 0, armedAlert: false },
	{ accountId: 'rrsp', ticker: 'VFV', market: 'TSX', name: 'Vanguard S&P 500 Index ETF', quantity: 310, costNative: 31_900, costCad: 31_900, close: 152.37, prevClose: 151.9, closeDate: '2026-11-30', realizedNative: 0, realizedCad: 0, dividendsNative: 905.1, dividendsCad: 905.1, armedAlert: false },
	{ accountId: 'rrsp', ticker: 'VTI', market: 'US', name: 'Vanguard Total Stock Market ETF', quantity: 55.5, costNative: 13_480, costCad: 17_820, close: 301.44, prevClose: 299.1, closeDate: '2026-11-28', realizedNative: 0, realizedCad: 0, dividendsNative: 402.6, dividendsCad: 546.2, armedAlert: false },
	{ accountId: 'nonreg', ticker: 'TD', market: 'TSX', name: 'Toronto-Dominion Bank', quantity: 200, costNative: 16_880, costCad: 16_880, close: 79.15, prevClose: 80.02, closeDate: '2026-11-30', realizedNative: -420, realizedCad: -420, dividendsNative: 1_632, dividendsCad: 1_632, armedAlert: true },
	{ accountId: 'nonreg', ticker: 'BN', market: 'TSX', name: 'Brookfield Corp.', quantity: 120, costNative: 6_240, costCad: 6_240, close: 71.5, prevClose: 70.1, closeDate: '2026-11-30', realizedNative: 0, realizedCad: 0, dividendsNative: 61.2, dividendsCad: 61.2, armedAlert: false },
	{ accountId: 'usd', ticker: 'AAPL', market: 'US', name: 'Apple Inc.', quantity: 45, costNative: 7_150, costCad: 9_520, close: 238.9, prevClose: 236.2, closeDate: '2026-11-30', realizedNative: 1_210, realizedCad: 1_640, dividendsNative: 88.4, dividendsCad: 120.1, armedAlert: false },
	{ accountId: 'usd', ticker: 'MSFT', market: 'US', name: 'Microsoft Corp.', quantity: 20, costNative: 7_980, costCad: 10_840, close: 452.1, prevClose: 458.7, closeDate: '2026-11-30', realizedNative: 0, realizedCad: 0, dividendsNative: 131.2, dividendsCad: 178.4, armedAlert: true },
	{ accountId: 'usd', ticker: 'KO', market: 'US', name: 'Coca-Cola Co.', quantity: 0.4521, costNative: 28.1, costCad: 38.2, close: 69.8, prevClose: 69.5, closeDate: '2026-11-30', realizedNative: 0, realizedCad: 0, dividendsNative: 0.42, dividendsCad: 0.58, armedAlert: false }
];

const currencyOf = (m: Market): Currency => (m === 'TSX' ? 'CAD' : 'USD');

export type Holding = RawHolding & {
	currency: Currency;
	valueNative: number;
	valueCad: number;
	dayChangeNative: number;
	dayChangeCad: number;
	dayChangePct: number;
	returnNative: number;
	returnCad: number;
	returnCadAmount: number;
	stale: boolean;
};

export const holdings: Holding[] = raw.map((h) => {
	const currency = currencyOf(h.market);
	const rate = currency === 'USD' ? fx.usdCad : 1;
	const prevRate = currency === 'USD' ? fx.prevUsdCad : 1;
	const valueNative = h.quantity * h.close;
	const valueCad = valueNative * rate;
	const prevValueCad = h.quantity * h.prevClose * prevRate;
	const gainNative = valueNative + h.realizedNative + h.dividendsNative - h.costNative;
	const returnCadAmount = valueCad + h.realizedCad + h.dividendsCad - h.costCad;
	return {
		...h,
		currency,
		valueNative,
		valueCad,
		dayChangeNative: h.quantity * (h.close - h.prevClose),
		dayChangeCad: valueCad - prevValueCad,
		dayChangePct: (valueCad - prevValueCad) / prevValueCad,
		returnNative: gainNative / h.costNative,
		returnCad: returnCadAmount / h.costCad,
		returnCadAmount,
		stale: h.closeDate !== latestUpdate.closeDate
	};
});

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function rollup(hs: Holding[]) {
	const valueCad = sum(hs.map((h) => h.valueCad));
	const dayChangeCad = sum(hs.map((h) => h.dayChangeCad));
	const costCad = sum(hs.map((h) => h.costCad));
	const returnCadAmount = sum(hs.map((h) => h.returnCadAmount));
	return {
		valueCad,
		dayChangeCad,
		dayChangePct: dayChangeCad / (valueCad - dayChangeCad),
		costCad,
		returnCadAmount,
		returnCad: returnCadAmount / costCad,
		dividendsCad: sum(hs.map((h) => h.dividendsCad)),
		realizedCad: sum(hs.map((h) => h.realizedCad))
	};
}

export const portfolio = rollup(holdings);

export const accountRollups = accounts.map((a) => {
	const hs = holdings.filter((h) => h.accountId === a.id);
	return { account: a, holdings: hs, ...rollup(hs) };
});

export type Dividend = {
	date: string;
	accountId: string;
	ticker: string;
	currency: Currency;
	amountNative: number;
	withholdingNative: number;
	amountCad: number;
};

export const recentDividends: Dividend[] = [
	{ date: '2026-11-28', accountId: 'nonreg', ticker: 'TD', currency: 'CAD', amountNative: 210, withholdingNative: 0, amountCad: 210 },
	{ date: '2026-11-15', accountId: 'usd', ticker: 'MSFT', currency: 'USD', amountNative: 14.11, withholdingNative: 2.49, amountCad: 19.43 },
	{ date: '2026-11-14', accountId: 'usd', ticker: 'AAPL', currency: 'USD', amountNative: 9.18, withholdingNative: 1.62, amountCad: 12.65 },
	{ date: '2026-11-01', accountId: 'tfsa', ticker: 'ENB', currency: 'CAD', amountNative: 141.38, withholdingNative: 0, amountCad: 141.38 },
	{ date: '2026-10-03', accountId: 'rrsp', ticker: 'VTI', currency: 'USD', amountNative: 52.4, withholdingNative: 0, amountCad: 72.1 }
];

export const dividendsByMonthCad = [
	{ month: 'Jun', cad: 312 }, { month: 'Jul', cad: 488 }, { month: 'Aug', cad: 196 },
	{ month: 'Sep', cad: 402 }, { month: 'Oct', cad: 530 }, { month: 'Nov', cad: 383 }
];
export const dividendsYtdCad = 4_210.5;
export const dividendsTrailing12Cad = 4_588.2;

export type WatchItem = {
	ticker: string;
	market: Market;
	name: string;
	currency: Currency;
	close: number;
	priceWhenAdded: number;
	addedOn: string;
	targetPrice: number | null;
	note: string;
	armedAlert: boolean;
};

export const watchlist: WatchItem[] = [
	{ ticker: 'CNR', market: 'TSX', name: 'Canadian National Railway', currency: 'CAD', close: 148.2, priceWhenAdded: 162.5, addedOn: '2026-08-12', targetPrice: 145, note: 'Wait for sub-145', armedAlert: true },
	{ ticker: 'COST', market: 'US', name: 'Costco Wholesale', currency: 'USD', close: 912.4, priceWhenAdded: 880, addedOn: '2026-10-01', targetPrice: 850, note: 'Pricey, watch earnings', armedAlert: false },
	{ ticker: 'ATD', market: 'TSX', name: 'Alimentation Couche-Tard', currency: 'CAD', close: 76.9, priceWhenAdded: 74.1, addedOn: '2026-09-20', targetPrice: null, note: '', armedAlert: false },
	{ ticker: 'NVDA', market: 'US', name: 'NVIDIA Corp.', currency: 'USD', close: 141.6, priceWhenAdded: 128.3, addedOn: '2026-06-02', targetPrice: 120, note: 'Only on a big pullback', armedAlert: true }
];

export type FiredAlert = {
	ticker: string;
	market: Market;
	currency: Currency;
	direction: 'above' | 'below';
	threshold: number;
	close: number;
	held: boolean;
};

export const firedAlerts: FiredAlert[] = [
	{ ticker: 'SHOP', market: 'TSX', currency: 'CAD', direction: 'above', threshold: 185, close: 188.2, held: true },
	{ ticker: 'CNR', market: 'TSX', currency: 'CAD', direction: 'below', threshold: 150, close: 148.2, held: false }
];

export const accountName = (id: string) => accounts.find((a) => a.id === id)?.type ?? id;

export function money(n: number, currency: Currency = 'CAD', digits = 2) {
	return new Intl.NumberFormat('en-CA', {
		style: 'currency',
		currency,
		currencyDisplay: 'narrowSymbol',
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	}).format(n) + (currency === 'USD' ? ' USD' : '');
}

export function signedMoney(n: number, currency: Currency = 'CAD', digits = 2) {
	return (n >= 0 ? '+' : '−') + money(Math.abs(n), currency, digits);
}

export function pct(n: number, digits = 2) {
	return (n >= 0 ? '+' : '−') + Math.abs(n * 100).toFixed(digits) + '%';
}

export const tone = (n: number) => (n >= 0 ? 'text-emerald-600' : 'text-red-600');
