import type { AiAnalysisResult } from '#lib/ai-analysis.js';
import type { Market } from '#lib/securities.js';

/**
 * What an analyst is asked, from stored data only. The prices are decimal strings in the share
 * terms of `closeDate`; `close` is null while the Security awaits its first one.
 */
export type AnalystRequest = {
	ticker: string;
	market: Market;
	name: string;
	currency: string;
	close: string | null;
	closeDate: string | null;
	targetPrice: string | null;
	baselineClose: string | null;
	promptVersion: number;
};

/** Whoever answers an AI analysis. `analyze` rejects when it can't. */
export type Analyst = {
	/** Saved with each AI analysis. */
	model: string;
	analyze: (request: AnalystRequest) => Promise<AiAnalysisResult>;
};
