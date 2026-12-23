import type { DailyUpdateOutcome } from '#lib/daily-update.js';
import type { Security } from '#lib/securities.js';

import { type AlertNotifier, checkArmedAlerts, notifyFiredAlerts } from './alerts';
import { dailyUpdateRunQueries, priceQueries } from './db/queries';
import { logger } from './logger';
import { getMarketData } from './market-data/index';
import type {
	FailedSeries,
	MarketData,
	MarketDataAnswer,
	MarketDataFailure,
	ProviderAttempt
} from './market-data/types';
import { storeProviderSplits } from './splits';
import { trackedSecurities } from './tracked-securities';
import { fillWatchBaselines } from './watchlist';

// Each series is fetched from its newest stored date (inclusive, so provider corrections land). No
// retries: the next run catches up whatever this one missed.

/** The provider answers with whatever history its plan offers (one year on EODHD's free plan). */
const BACKFILL_FROM = '2000-01-01';

const KEEP_RUNS_MS = 30 * 86_400_000;

type Series = { kind: 'fx' } | { kind: 'closes' | 'splits'; security: Security };

type StoppedBy = Extract<MarketDataFailure, 'rateLimited' | 'authFailed'>;

/**
 * A Backfill or splits only ask the first provider, so one failing there leaves the others for the
 * series after it.
 */
function stopsTheRun(
	result: { kind: MarketDataFailure; attempts: ProviderAttempt[] },
	providers: readonly string[]
): result is { kind: StoppedBy; attempts: ProviderAttempt[] } {
	return (
		(result.kind === 'rateLimited' || result.kind === 'authFailed') &&
		providers.every((name) => result.attempts.some((attempt) => attempt.provider === name))
	);
}

type DailyUpdateSummary = {
	outcome: DailyUpdateOutcome;
	series: number;
	failedSeries: number;
	stoppedBy: StoppedBy | null;
};

const utcDate = (date: Date) => date.toISOString().slice(0, 10);

const seriesName = (series: Series) =>
	series.kind === 'fx'
		? 'USD/CAD'
		: `${series.security.ticker}.${series.security.market}${series.kind === 'splits' ? ' splits' : ''}`;

type SeriesResult = { kind: 'ok' } | { kind: MarketDataFailure; attempts: ProviderAttempt[] };

/**
 * `refused` holds the providers already reported for refusing our key, so each is reported once.
 * Never throws for a provider failure.
 */
async function updateSeries(
	marketData: MarketData,
	series: Series,
	today: string,
	refused = new Set<string>()
): Promise<SeriesResult> {
	if (series.kind === 'fx') {
		const last = priceQueries.lastFxDate('USD');
		const result = await marketData.getFxRates('USD', 'CAD', last ?? BACKFILL_FROM, today, {
			backfill: !last
		});
		reportRefusals(series, result, refused);
		if (result.kind !== 'ok') return logFailure(series, result);
		priceQueries.upsertFxRates('USD', result.value);
		return result;
	}
	if (series.kind === 'splits') {
		const result = await marketData.getSplits(series.security, BACKFILL_FROM);
		reportRefusals(series, result, refused);
		if (result.kind !== 'ok') return logFailure(series, result);
		storeProviderSplits(series.security, result.value);
		return result;
	}
	const last = priceQueries.lastCloseDate(series.security.id);
	const result = await marketData.getCloses(series.security, last ?? BACKFILL_FROM, today, {
		backfill: !last
	});
	reportRefusals(series, result, refused);
	if (result.kind !== 'ok') return logFailure(series, result);
	priceQueries.upsertCloses(series.security.id, result.value);
	return result;
}

/**
 * A refused key needs a person: `error` reports it to Sentry, even when the next provider served
 * the series.
 */
function reportRefusals(series: Series, result: MarketDataAnswer<unknown>, refused: Set<string>) {
	for (const attempt of result.attempts ?? []) {
		if (attempt.kind !== 'authFailed' || refused.has(attempt.provider)) continue;
		refused.add(attempt.provider);
		logger.error('Market data provider refused our API key', undefined, {
			series: seriesName(series),
			...attempt
		});
	}
}

function logFailure(
	series: Series,
	result: { kind: MarketDataFailure; detail?: string; attempts: ProviderAttempt[] }
): SeriesResult {
	if (result.kind !== 'authFailed') {
		logger.warn('Daily update skipped a series', {
			series: seriesName(series),
			kind: result.kind,
			detail: result.detail,
			attempts: result.attempts
		});
	}
	return result;
}

function outcomeOf(series: number, failed: number, stoppedBy: StoppedBy | null) {
	if (stoppedBy === 'authFailed' || failed === series) return 'failed';
	return failed === 0 ? 'ok' : 'partial';
}

function recordRun(
	startedAt: Date,
	finishedAt: Date,
	outcome: DailyUpdateOutcome,
	failures: FailedSeries[]
) {
	dailyUpdateRunQueries.insert({
		startedAt,
		finishedAt,
		outcome,
		failedSeries: failures.length,
		failures
	});
	dailyUpdateRunQueries.pruneBefore(new Date(startedAt.getTime() - KEEP_RUNS_MS));
}

/**
 * A run that throws is still recorded, as `failed`, so the band doesn't go on showing the last good
 * run.
 */
export async function runDailyUpdate({
	marketData,
	notifier,
	now = () => new Date()
}: {
	marketData: MarketData;
	notifier: AlertNotifier;
	now?: () => Date;
}): Promise<DailyUpdateSummary> {
	const startedAt = now();
	const today = utcDate(startedAt);
	let series: Series[] = [{ kind: 'fx' }];
	const updated = new Set<Series>();
	const tried = new Map<Series, ProviderAttempt[]>();
	const failures = () =>
		series
			.filter((s) => !updated.has(s))
			.map((s) => ({ series: seriesName(s), attempts: tried.get(s) ?? [] }));
	try {
		const tracked = trackedSecurities();
		const splitsToday = startedAt.getUTCDay() === 0;
		// Only the first provider serves splits, so spend its calls on them before the closes, which
		// can fall through to the next.
		series = [
			...series,
			...(splitsToday ? tracked.map((security) => ({ kind: 'splits' as const, security })) : []),
			...tracked.map((security) => ({ kind: 'closes' as const, security }))
		];

		let stoppedBy: StoppedBy | null = null;
		const refused = new Set<string>();
		for (const s of series) {
			// After a stop, the series left are counted as not updated without calling a provider.
			if (stoppedBy) break;
			const result = await updateSeries(marketData, s, today, refused);
			if (result.kind === 'ok') {
				updated.add(s);
				continue;
			}
			tried.set(s, result.attempts);
			if (stopsTheRun(result, marketData.providers)) stoppedBy = result.kind;
		}

		fillWatchBaselines();

		// Alerts read stored closes only, so a run cut short by the provider still fires what it can.
		await notifyFiredAlerts(checkArmedAlerts(startedAt), notifier);

		const failed = failures();
		const summary: DailyUpdateSummary = {
			outcome: outcomeOf(series.length, failed.length, stoppedBy),
			series: series.length,
			failedSeries: failed.length,
			stoppedBy
		};
		recordRun(startedAt, now(), summary.outcome, failed);
		logger.info('Market data calls left today', await marketData.callsLeftByProvider());
		return summary;
	} catch (error) {
		try {
			recordRun(startedAt, now(), 'failed', failures());
		} catch (recordError) {
			logger.error('Failed to record a failed daily update', recordError);
		}
		throw error;
	}
}

/** Fire-and-forget: never rejects. If it fails, the next Daily update backfills. */
export async function backfillNewSecurity(
	security: Security,
	marketData: () => MarketData = getMarketData
): Promise<void> {
	try {
		// No later than the newest stored close: a later one would move the dashboard's latest trading
		// date for every Holding.
		const to = priceQueries.tradingDates().latest ?? utcDate(new Date());
		const provider = marketData();
		const { kind } = await updateSeries(provider, { kind: 'closes', security }, to);
		if (kind === 'ok') {
			logger.info('Backfilled new security', { securityId: security.id });
			// It may have been put on the watchlist while its closes were on the way.
			fillWatchBaselines();
		}
		if (kind === 'rateLimited' || kind === 'authFailed') return;
		await updateSeries(provider, { kind: 'splits', security }, to);
	} catch (error) {
		logger.error('Backfill of new security failed', error, { securityId: security.id });
	}
}
