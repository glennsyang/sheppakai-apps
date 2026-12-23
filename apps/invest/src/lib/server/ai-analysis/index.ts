import { ANTHROPIC_API_KEY } from '$app/env/private';

import {
	type AiAnalysis,
	type AiAnalysisProvider,
	DAILY_AI_ANALYSIS_LIMIT,
	type LatestStance
} from '#lib/ai-analysis.js';

import { aiAnalysisProvider } from '../app-settings';
import { getDb } from '../db/index';
import { aiAnalysisQueries, watchlistQueries } from '../db/queries';
import { logger } from '../logger';
import { watchlistForUser, type WatchlistRow } from '../watchlist';
import { createClaudeAnalyst } from './claude';
import { createFakeAnalyst } from './fake';
import { PROMPT_VERSION } from './prompt';
import { analystRequest } from './request';
import type { Analyst } from './types';

type AiAnalysisRun =
	| { status: 'ok'; analysis: AiAnalysis }
	| { status: 'notFound' }
	| { status: 'off' }
	| { status: 'limitReached' }
	| { status: 'failed' };

const ANALYSTS: Record<AiAnalysisProvider, () => Analyst | null> = {
	off: () => null,
	fake: createFakeAnalyst,
	claude: () => createClaudeAnalyst(ANTHROPIC_API_KEY)
};

export function currentAnalyst(): Analyst | null {
	return ANALYSTS[aiAnalysisProvider()]();
}

const inProgress = new Map<
	string,
	{ userId: string; day: string; model: string; run: Promise<AiAnalysisRun> }
>();

/**
 * Runs in progress count too, or several at once could pass the limit. Per model, so free fake runs
 * don't use up Claude's.
 */
function limitReached(userId: string, day: string, model: string): boolean {
	const running = [...inProgress.values()].filter(
		(r) => r.userId === userId && r.day === day && r.model === model
	);
	return (
		aiAnalysisQueries.countOnDay(userId, day, model) + running.length >= DAILY_AI_ANALYSIS_LIMIT
	);
}

/**
 * Answers the one already saved that day unless `runAgain`. A second call while one is running
 * shares it, so pressing Analyze twice pays once. Never throws.
 */
export async function runAiAnalysis(
	userId: string,
	entryId: string,
	{
		analyst,
		today,
		runAgain = false
	}: { analyst: Analyst | null; today: string; runAgain?: boolean }
): Promise<AiAnalysisRun> {
	if (!analyst) return { status: 'off' };
	try {
		const entry = watchlistForUser(userId, today).find((row) => row.id === entryId);
		if (!entry) return { status: 'notFound' };

		// Before the saved one, which a Run again in progress is about to replace.
		const key = `${entryId} ${today} ${analyst.model}`;
		const running = inProgress.get(key);
		// Awaits only when there is one: pausing here otherwise would let two presses both start a run.
		const shared = running && (await running.run);
		if (shared?.status === 'ok') return shared;

		const saved = runAgain
			? undefined
			: aiAnalysisQueries.latestOnDay(entryId, today, analyst.model);
		if (saved) return { status: 'ok', analysis: saved };
		if (shared) return shared;
		if (limitReached(userId, today, analyst.model)) return { status: 'limitReached' };

		const run = askAnalyst(userId, entry, { analyst, today });
		inProgress.set(key, { userId, day: today, model: analyst.model, run });
		try {
			return await run;
		} finally {
			inProgress.delete(key);
		}
	} catch (error) {
		return failed(error, { userId, entryId, model: analyst.model });
	}
}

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

/** A failed read must not fail the page. */
function readSaved<T>(userId: string, nothing: T, read: () => T): T {
	try {
		return aiAnalysisProvider() === 'off' ? nothing : read();
	} catch (error) {
		logger.error('Failed to read saved AI analyses', error, { userId });
		return nothing;
	}
}

export function latestStances(userId: string): Record<string, LatestStance> {
	return readSaved(userId, {}, () =>
		Object.fromEntries(
			aiAnalysisQueries
				.stancesOldestFirst(userId)
				.map(({ watchlistEntryId, ...latest }) => [watchlistEntryId, latest])
		)
	);
}

export function aiAnalysisHistory(userId: string, securityId: string): AiAnalysis[] {
	return readSaved(userId, [], () => {
		const entry = watchlistQueries.findBySecurity(getDb(), userId, securityId);
		return entry ? aiAnalysisQueries.listForEntry(entry.id) : [];
	});
}
