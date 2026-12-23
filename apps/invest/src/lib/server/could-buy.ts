import { couldBuyForUser } from './holdings/index';
import { logger } from './logger';

export const NO_COULD_BUY: ReturnType<typeof couldBuyForUser>['couldBuy'] = {
	accounts: [],
	chosen: null
};

/** Reads every Transaction for Cash, so a failure shows nothing rather than failing the page. */
export function loadCouldBuy(userId: string, url: URL): ReturnType<typeof couldBuyForUser> {
	try {
		return couldBuyForUser(userId, url.searchParams.get('buyWith'));
	} catch (error) {
		logger.error('Failed to load what could I buy:', error, { userId });
		return { couldBuy: NO_COULD_BUY, sharesFor: () => null };
	}
}
