import type { AlertDirection } from './alerts';
import type { TradeType } from './transactions';

type PricePoint = { date: string; close: number };

export type PriceHistory = { daily: PricePoint[]; weekly: PricePoint[] };

export type PriceLine =
	| { kind: 'target'; price: number }
	| { kind: 'alert'; direction: AlertDirection; price: number };

export type TransactionMarker = { date: string; type: TradeType; quantity: string; price: number };
