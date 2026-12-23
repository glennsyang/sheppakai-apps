// The glossary **AI analysis**: Claude's dated, cited view on whether to buy one Watchlist entry's
// Security. Analysis, not advice.

/** Who answers an AI analysis; `off` turns the feature off, `fake` is canned and free. */
export const AI_ANALYSIS_PROVIDERS = ['off', 'fake', 'claude'] as const;
export type AiAnalysisProvider = (typeof AI_ANALYSIS_PROVIDERS)[number];

/** How the Admin settings form names each one. */
export const AI_ANALYSIS_PROVIDER_LABELS: Record<AiAnalysisProvider, string> = {
	off: 'Off',
	fake: 'Fake (canned answer)',
	claude: 'Claude'
};

export const STANCES = ['buy_now', 'wait_for_target', 'pass', 'needs_more_research'] as const;
export type Stance = (typeof STANCES)[number];

export const STANCE_LABELS: Record<Stance, string> = {
	buy_now: 'Buy now',
	wait_for_target: 'Wait for target',
	pass: 'Pass',
	needs_more_research: 'Needs more research'
};

export const CONFIDENCES = ['low', 'medium', 'high'] as const;

export type AiAnalysisSource = { title: string; url: string };

/** What an analyst answers. */
export type AiAnalysisResult = {
	stance: Stance;
	confidence: (typeof CONFIDENCES)[number];
	summary: string;
	reasonsFor: string[];
	reasonsAgainst: string[];
	targetPriceView: string;
	whatWouldChangeThis: string[];
	sources: AiAnalysisSource[];
};

/**
 * A saved one, dated with its `APP_TIME_ZONE` day (`YYYY-MM-DD`), and the prices it used: decimal
 * strings in that day's share terms, `null` when there was none.
 */
export type AiAnalysis = AiAnalysisResult & {
	id: string;
	day: string;
	createdAt: Date;
	close: string | null;
	closeDate: string | null;
	targetPrice: string | null;
};

/** What a Watchlist row shows of an entry's newest AI analysis. */
export type LatestStance = Pick<AiAnalysis, 'stance' | 'day' | 'createdAt'>;

/**
 * What a Watchlist row shows once Analyze answers: the answer, unless it is older than the one
 * shown. It can be, as Analyze answers the current provider's saved one and the row shows any's.
 */
export function newerStance(shown: LatestStance | undefined, answer: LatestStance): LatestStance {
	return shown && shown.createdAt > answer.createdAt ? shown : answer;
}

/**
 * Most AI analyses a user can have saved in one `APP_TIME_ZONE` day from one model, as each one
 * costs money. Removing a Watchlist entry deletes its own, so those stop counting.
 */
export const DAILY_AI_ANALYSIS_LIMIT = 5;

export const ANALYZE_FAILED = "Couldn't analyze, try again";
