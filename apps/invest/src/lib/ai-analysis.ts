export const AI_ANALYSIS_PROVIDERS = ['off', 'fake', 'claude'] as const;
export type AiAnalysisProvider = (typeof AI_ANALYSIS_PROVIDERS)[number];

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

/** Prices are decimal strings in that day's share terms; `null` when there was none. */
export type AiAnalysis = AiAnalysisResult & {
	id: string;
	day: string;
	createdAt: Date;
	close: string | null;
	closeDate: string | null;
	targetPrice: string | null;
};

export type LatestStance = Pick<AiAnalysis, 'stance' | 'day' | 'createdAt'>;

/** Analyze answers the current provider's saved analysis, which can be older than the one shown. */
export function newerStance(shown: LatestStance | undefined, answer: LatestStance): LatestStance {
	return shown && shown.createdAt > answer.createdAt ? shown : answer;
}

/** Per user, day and model: each one costs money. */
export const DAILY_AI_ANALYSIS_LIMIT = 5;

export const ANALYZE_FAILED = "Couldn't analyze, try again";
