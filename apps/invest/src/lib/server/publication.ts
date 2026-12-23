import type { Publication } from '#lib/daily-update.js';

import { dailyUpdateRunQueries, priceQueries } from './db/queries';
import { logger } from './logger';

/**
 * `null` before the first run; `undefined` if it can't be read, so the band doesn't claim no update
 * has run.
 */
export function publication(): Publication | null | undefined {
	try {
		const run = dailyUpdateRunQueries.latest();
		if (!run) return null;
		const dates = [...priceQueries.latestCloseDateByMarket().values()].toSorted();
		return { ...run, closesOf: dates.at(-1) ?? null };
	} catch (error) {
		logger.error('Failed to load the last daily update:', error);
		return undefined;
	}
}
