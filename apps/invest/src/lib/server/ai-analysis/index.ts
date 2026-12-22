// Runs the glossary **AI analysis** for a Watchlist entry: the only way a page reaches an analyst.

import { ANTHROPIC_API_KEY } from '$app/env/private';

import type { AiAnalysis, AiAnalysisProvider } from '#lib/ai-analysis.js';

import { aiAnalysisProvider } from '../app-settings';
import { aiAnalysisQueries } from '../db/queries';
import { logger } from '../logger';
import { watchlistForUser, type WatchlistRow } from '../watchlist';
import { createClaudeAnalyst } from './claude';
import { createFakeAnalyst } from './fake';
import { PROMPT_VERSION } from './prompt';
import { analystRequest } from './request';
import type { Analyst } from './types';

type AiAnalysisRun =
	| { status: 'ok'; analysis: AiAnalysis }
	/** No such Watchlist entry, or another user's. */
	| { status: 'notFound' }
	| { status: 'off' }
	/** Already logged; nothing was saved. */
	| { status: 'failed' };

const ANALYSTS: Record<AiAnalysisProvider, () => Analyst | null> = {
	off: () => null,
	fake: createFakeAnalyst,
	claude: () => createClaudeAnalyst(ANTHROPIC_API_KEY)
};

/** The analyst the AI analysis provider picks, or `null` while it is off. */
export function currentAnalyst(): Analyst | null {
	return ANALYSTS[aiAnalysisProvider()]();
}

/** Runs still waiting for the analyst, by Watchlist entry and day. */
const inProgress = new Map<string, Promise<AiAnalysisRun>>();

/**
 * The AI analysis of one of the user's Watchlist entries for `today`: the one already saved that
 * day, else a new one from the analyst (`null`: the feature is off). A second call while one is
 * running shares it, so pressing Analyze twice pays once. Never throws.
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

		const key = `${entryId} ${today}`;
		const running = inProgress.get(key);
		if (running) return await running;
		const run = askAnalyst(userId, entry, { analyst, today });
		inProgress.set(key, run);
		try {
			return await run;
		} finally {
			inProgress.delete(key);
		}
	} catch (error) {
		return failed(error, { userId, entryId, model: analyst.model });
	}
}

/** Asks the analyst and saves the answer. Never throws. */
async function askAnalyst(
	userId: string,
	entry: WatchlistRow,
	{ analyst, today }: { analyst: Analyst; today: string }
): Promise<AiAnalysisRun> {
	try {
		const request = await analystRequest(userId, entry, today);
		const result = await analyst.analyze(request);
		const analysis = aiAnalysisQueries.insert({
			...result,
			close: request.close,
			closeDate: request.closeDate,
			targetPrice: request.targetPrice,
			baselineClose: request.baselineClose,
			promptVersion: PROMPT_VERSION,
			userId,
			watchlistEntryId: entry.id,
			day: today,
			model: analyst.model
		});
		return { status: 'ok', analysis };
	} catch (error) {
		return failed(error, { userId, entryId: entry.id, model: analyst.model });
	}
}

function failed(
	error: unknown,
	context: { userId: string; entryId: string; model: string }
): AiAnalysisRun {
	logger.error('AI analysis failed', error, context);
	return { status: 'failed' };
}
