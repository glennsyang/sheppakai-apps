import type { AiAnalysisResult } from '#lib/ai-analysis.js';
import type { Market } from '#lib/securities.js';

import type { PriceStats } from './price-stats';

/**
 * Prices are in the Security's currency and today's share terms; changes and shares are fractions.
 * `null` is not known, never zero.
 */
export type AnalystRequest = {
	ticker: string;
	market: Market;
	name: string;
	currency: string;
	today: string;
	close: string | null;
	closeDate: string | null;
	targetPrice: string | null;
	targetPriceDate: string | null;
	baselineClose: string | null;
	baselineDate: string | null;
	changeSinceAdded: string | null;
	targetDistance: string | null;
	priceStats: PriceStats | null;
	note: string | null;
	holdings: {
		ticker: string;
		market: string;
		valueCad: string | null;
		portfolioShare: string | null;
	}[];
	ownHoldings: { quantity: string; averageCost: string | null; valueCad: string | null }[];
	cash: { totalCad: string; accountsNotCounted: number } | null;
};

export type Analyst = {
	model: string;
	analyze: (request: AnalystRequest) => Promise<AiAnalysisResult>;
};
