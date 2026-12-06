import type { AlertDirection } from './alerts';
import type { TradeType } from './transactions';

// What the Security page's price chart draws besides the closes (#476). Prices are in today's
// share terms, as numbers for display only.

/** A horizontal line on the price chart: the Watchlist target, or an armed Alert's price. */
export type PriceLine =
	| { kind: 'target'; price: number }
	| { kind: 'alert'; direction: AlertDirection; price: number };

/** A buy or sell on the price chart, at its price per share. */
export type TradeMarker = { date: string; type: TradeType; quantity: string; price: number };
