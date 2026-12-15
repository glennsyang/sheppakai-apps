import { couldBuyForUser } from './holdings/index';
import { logger } from './logger';

/** What could I buy with no Account to choose: nothing shown. */
export const NO_COULD_BUY: ReturnType<typeof couldBuyForUser>['couldBuy'] = {
	accounts: [],
	chosen: null
};

/**
 * What could I buy for a page's load (`couldBuyForUser`), with the Account picked in its
 * `?buyWith=`. It reads every Transaction for Cash, so a failure shows no Account and no
 * quantities rather than failing the page they sit on.
 */
export function loadCouldBuy(userId: string, url: URL): ReturnType<typeof couldBuyForUser> {
	try {
		return couldBuyForUser(userId, url.searchParams.get('buyWith'));
	} catch (error) {
		logger.error('Failed to load what could I buy:', error, { userId });
		return { couldBuy: NO_COULD_BUY, sharesFor: () => null };
	}
}
