import { todayInAppTimeZone } from '#lib/utils/dates.js';

import { alertsForUser } from '../alerts';
import { getDb } from '../db/index';
import { splitQueries } from '../db/queries';
import { cashByAccountForUser } from '../holdings/index';
import { transactionsForUser } from '../transactions-list';
import { watchlistForUser } from '../watchlist';

// One record as the list routes show it: what `GET …/{id}` and every write answer.

export const accountRecord = (userId: string, id: string) =>
	cashByAccountForUser(userId).find((account) => account.id === id);

export const transactionRecord = async (userId: string, id: string) =>
	(await transactionsForUser(userId, { id })).at(0);

export const splitRecord = (id: string) => splitQueries.findById(getDb(), id);

export const watchRecord = (userId: string, id: string) =>
	watchlistForUser(userId, todayInAppTimeZone()).find((entry) => entry.id === id);

export const alertRecord = (userId: string, id: string) =>
	alertsForUser(userId, todayInAppTimeZone()).find((alert) => alert.id === id);
