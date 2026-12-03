import type { Security } from '#lib/securities.js';
import { logger } from '#lib/server/logger.js';

/**
 * Called once when picking a result creates a Security, so its closes and splits arrive straight
 * away rather than at the next Daily update. Fire-and-forget: must never throw or block the pick.
 *
 * TODO(#470): fetch the Security's closes (backfill) and splits through `getMarketData()` here.
 * Until then the next Daily update fills them in.
 */
export function backfillNewSecurity(security: Security): void {
	logger.info('Security added; backfill waits for the Daily update', {
		securityId: security.id,
		ticker: security.ticker,
		market: security.market
	});
}
