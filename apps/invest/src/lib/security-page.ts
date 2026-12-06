import type { AlertDirection } from './alerts';
import type { TradeType } from './transactions';

// What the Security page's price chart draws (#476). Prices are in today's
// share terms, as numbers for display only.

/** A price chart point: a close in today's share terms. */
type PricePoint = { date: string; close: number };

/** What the load sends: daily points for the last year, weekly ones for everything. */
export type PriceHistory = { daily: PricePoint[]; weekly: PricePoint[] };

/** A horizontal line on the price chart: the Watchlist target, or an armed Alert's price. */
export type PriceLine =
	| { kind: 'target'; price: number }
	| { kind: 'alert'; direction: AlertDirection; price: number };

/** A buy or sell on the price chart, at its price per share. */
export type TransactionMarker = { date: string; type: TradeType; quantity: string; price: number };
