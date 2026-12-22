import type { AiAnalysisResult } from '#lib/ai-analysis.js';
import type { Market } from '#lib/securities.js';

import type { PriceStats } from './price-stats';

/**
 * What an analyst is asked, from stored data only. Amounts are decimal strings; prices are in the
 * Security's currency and the share terms of `today`. Changes, distances and shares are fractions
 * (`'0.05'` is 5%). `null` is not known, never zero.
 */
export type AnalystRequest = {
	ticker: string;
	market: Market;
	name: string;
	currency: string;
	/** `YYYY-MM-DD` in `APP_TIME_ZONE`. */
	today: string;
	/** `null` while the Security awaits its first close. */
	close: string | null;
	closeDate: string | null;
	targetPrice: string | null;
	/** The day the Target price was set. */
	targetPriceDate: string | null;
	baselineClose: string | null;
	baselineDate: string | null;
	/** From the baseline to the close. */
	changeSinceAdded: string | null;
	/** From the close to the Target price: negative when the target is below it. */
	targetDistance: string | null;
	priceStats: PriceStats | null;
	/** The user's own text. */
	note: string | null;
	/** One per Security and Account; `portfolioShare` is of the Portfolio's value, Cash left out. */
	holdings: {
		ticker: string;
		market: string;
		valueCad: string | null;
		portfolioShare: string | null;
	}[];
	/** The Holdings of this Security, average cost per share in its currency. */
	ownHoldings: { quantity: string; averageCost: string | null; valueCad: string | null }[];
	/** `null` when no Account has a cash start. */
	cash: { totalCad: string; accountsNotCounted: number } | null;
	promptVersion: number;
};

/** Whoever answers an AI analysis. `analyze` rejects when it can't. */
export type Analyst = {
	/** Saved with each AI analysis. */
	model: string;
	analyze: (request: AnalystRequest) => Promise<AiAnalysisResult>;
};
