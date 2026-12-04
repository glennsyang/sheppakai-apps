import type { Security } from '#lib/securities.js';

import { backfillSecurity } from '../daily-update';
import { logger } from '../logger';
import { getMarketData } from './index';

/**
 * Called once when picking a result creates a Security, so its closes arrive straight away rather
 * than at the next Daily update (splits on first add join with the splits ticket). Fire-and-forget:
 * the caller doesn't await it, and it never rejects; if it fails, the next Daily update finds no
 * closes and backfills them.
 */
export async function backfillNewSecurity(security: Security): Promise<void> {
	let marketData;
	try {
		marketData = getMarketData();
	} catch (error) {
		logger.error('Backfill of new security failed', error, { securityId: security.id });
		return;
	}
	await backfillSecurity(marketData, security, new Date());
}
