// Runs the glossary **AI analysis** for a Watchlist entry: the only way a page reaches an analyst.

import type { AiAnalysis, AiAnalysisProvider } from '#lib/ai-analysis.js';

import { aiAnalysisProvider } from '../app-settings';
import { aiAnalysisQueries } from '../db/queries';
import { logger } from '../logger';
import { watchlistForUser } from '../watchlist';
import { createFakeAnalyst } from './fake';
import type { Analyst } from './types';

/** Saved with each AI analysis. Raise it whenever what the analyst is sent or told changes. */
const PROMPT_VERSION = 1;

type AiAnalysisRun =
	| { status: 'ok'; analysis: AiAnalysis }
	/** No such Watchlist entry, or another user's. */
	| { status: 'notFound' }
	| { status: 'off' }
	/** Already logged; nothing was saved. */
	| { status: 'failed' };

const ANALYSTS: Record<AiAnalysisProvider, () => Analyst | null> = {
	off: () => null,
	fake: createFakeAnalyst
};

/** The analyst the AI analysis provider picks, or `null` while it is off. */
export function currentAnalyst(): Analyst | null {
	return ANALYSTS[aiAnalysisProvider()]();
}

/**
 * The AI analysis of one of the user's Watchlist entries for `today`: the one already saved that
 * day, else a new one from the analyst (`null`: the feature is off). Never throws.
 */
export async function runAiAnalysis(
	userId: string,
	entryId: string,
	{ analyst, today }: { analyst: Analyst | null; today: string }
): Promise<AiAnalysisRun> {
	if (!analyst) return { status: 'off' };
	try {
		const entry = watchlistForUser(userId, today).find((row) => row.id === entryId);
		if (!entry) return { status: 'notFound' };

		const saved = aiAnalysisQueries.latestOnDay(entryId, today);
		if (saved) return { status: 'ok', analysis: saved };

		const inputs = {
			close: entry.latestClose?.close ?? null,
			closeDate: entry.latestClose?.date ?? null,
			targetPrice: entry.shownTarget,
			baselineClose: entry.shownBaseline,
			promptVersion: PROMPT_VERSION
		};
		const { ticker, market, name, currency } = entry;
		const result = await analyst.analyze({ ticker, market, name, currency, ...inputs });
		const analysis = aiAnalysisQueries.insert({
			...result,
			...inputs,
			userId,
			watchlistEntryId: entryId,
			day: today,
			model: analyst.model
		});
		return { status: 'ok', analysis };
	} catch (error) {
		logger.error('AI analysis failed', error, { userId, entryId, model: analyst.model });
		return { status: 'failed' };
	}
}
