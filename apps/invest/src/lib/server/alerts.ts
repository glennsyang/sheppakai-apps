import type { PushNotification } from '@sheppakai/shared/web-push';

import { ALERT_DIRECTION_LABELS, type AlertDirection, alertMet } from '#lib/alerts.js';
import { formatMoney, parseDecimal, PRICE_DP } from '#lib/decimal.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import { getDb } from './db/index';
import { alertQueries, priceQueries, securityQueries, splitQueries } from './db/queries';
import type { SyncDb } from './db/queries/transactions';
import { closeInTermsOf, type HoldingSplit } from './holdings/derive';
import { logger } from './logger';
import { refuseOverTrackedCap } from './tracked-securities';
import { refuse, type WriteResult } from './write-result';

// Price Alerts (glossary **Alert**, **Armed** / **Fired**). An Alert's price is in the share terms
// of its `priceDate`, the day it was set; a close is compared with it only once both are in the
// terms of the later of the two dates (`closeInTermsOf`), so a Split in between never fires or
// hides one. An armed Alert counts toward the Tracked securities cap; a fired one doesn't.

type Close = { date: string; close: string };

type AlertPrice = { price: string; priceDate: string };

/** The later of `date` and the Alert's `priceDate`: the share terms a comparison is made in. */
const termsDate = (alert: AlertPrice, date: string) =>
	date > alert.priceDate ? date : alert.priceDate;

/** The Alert's price in the share terms of `date` (or of its `priceDate`, if later). */
const alertPriceAsOf = (alert: AlertPrice, date: string, splits: HoldingSplit[]) =>
	closeInTermsOf({ date: alert.priceDate, close: alert.price }, termsDate(alert, date), splits);

/** Whether `close` meets the Alert, both put in the share terms of the later of their dates. */
function closeMeetsAlert(
	alert: AlertPrice & { direction: AlertDirection },
	close: Close,
	splits: HoldingSplit[]
): boolean {
	const price = alertPriceAsOf(alert, close.date, splits);
	const adjusted = closeInTermsOf(close, termsDate(alert, close.date), splits);
	return alertMet(alert.direction, price.toString(), adjusted.toString());
}

/** The day before `date` (`YYYY-MM-DD`). */
function dayBefore(date: string): string {
	return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/**
 * Where a newly armed Alert's checking starts (its `lastCheckedDate`): just before the newest
 * stored close, so the next Daily update checks that close and every one after it, but never on
 * or before `firedDate`, so a re-armed Alert doesn't fire again on the close it fired on. `null`
 * with no close stored yet: the run then checks only the newest close it finds (the Backfill
 * brings a year at once).
 */
function checkFrom(securityId: string, firedDate: string | null = null): string | null {
	const latest = priceQueries.lastCloseDate(securityId);
	if (latest === undefined) return firedDate;
	const before = dayBefore(latest);
	return firedDate !== null && firedDate > before ? firedDate : before;
}

const splitsOf = (db: SyncDb, securityId: string) =>
	splitQueries.applied(db).filter((s) => s.securityId === securityId);

/**
 * The newest stored close, if the next Daily update will check it and it meets the Alert: the
 * met-at-creation warning.
 */
function closeAlreadyMeeting(
	db: SyncDb,
	alert: AlertPrice & {
		securityId: string;
		direction: AlertDirection;
		lastCheckedDate: string | null;
	}
): Close | null {
	const latest = priceQueries.recentCloses([alert.securityId]).get(alert.securityId)?.[0];
	if (!latest || (alert.lastCheckedDate !== null && latest.date <= alert.lastCheckedDate)) {
		return null;
	}
	return closeMeetsAlert(alert, latest, splitsOf(db, alert.securityId)) ? latest : null;
}

export type AlertChange =
	| {
			kind: 'create';
			values: {
				securityId: string;
				direction: AlertDirection;
				price: string;
				/** The day whose share terms `price` is in; today when left out. */
				priceDate?: string;
			};
	  }
	| { kind: 'rearm' | 'delete'; id: string };

/** A write's answer; `met` is the stored close an armed Alert already meets, if any. */
export type AlertWriteResult =
	| {
			ok: true;
			met: Close | null;
			/** The new Alert's id, when the write created one. */
			alertId?: string;
	  }
	| Exclude<WriteResult, { ok: true }>;

/**
 * Creates, re-arms or deletes one of the user's Alerts. Creating or re-arming is refused when it
 * would start tracking one Security too many. Either one already met by the newest close still
 * saves, and answers that close so the page can warn; the next Daily update fires it.
 */
export function writeAlert(
	userId: string,
	change: AlertChange,
	options: { maxTracked: number; today: string }
): AlertWriteResult {
	return getDb().transaction((db) => applyAlertChange(db, userId, change, options));
}

/** `writeAlert` inside a transaction the caller holds (the Watchlist's "also alert me"). */
export function applyAlertChange(
	db: SyncDb,
	userId: string,
	change: AlertChange,
	{ maxTracked, today }: { maxTracked: number; today: string }
): AlertWriteResult {
	const existing =
		change.kind === 'create' ? undefined : alertQueries.findForUser(db, userId, change.id);
	if (change.kind !== 'create' && !existing) {
		return refuse(404, 'That alert no longer exists. Refresh the page.');
	}
	if (change.kind === 'delete') {
		alertQueries.delete(db, userId, change.id);
		return { ok: true, met: null };
	}
	if (existing && existing.state !== 'fired') {
		return refuse(409, 'That alert is already armed. Refresh the page.');
	}

	const values = change.kind === 'create' ? change.values : undefined;
	const securityId = existing?.securityId ?? values?.securityId ?? '';
	if (!securityQueries.findById(db, securityId)) {
		return refuse(404, 'That security no longer exists. Refresh the page.');
	}
	const overCap = refuseOverTrackedCap(db, securityId, maxTracked);
	if (overCap) return overCap;

	if (existing) {
		const lastCheckedDate = checkFrom(securityId, existing.firedDate);
		alertQueries.rearm(db, userId, existing.id, lastCheckedDate);
		return { ok: true, met: closeAlreadyMeeting(db, { ...existing, lastCheckedDate }) };
	}
	if (!values) return refuse(404, 'That alert no longer exists. Refresh the page.');
	const price = parseDecimal(values.price, PRICE_DP);
	if (price === null) throw new Error(`Unvalidated price reached the write: "${values.price}"`);
	const alert = {
		userId,
		securityId,
		direction: values.direction,
		price,
		priceDate: values.priceDate ?? today,
		lastCheckedDate: checkFrom(securityId)
	};
	const alertId = alertQueries.insert(db, alert);
	return { ok: true, met: closeAlreadyMeeting(db, alert), alertId };
}

/**
 * Moves one of the user's armed Alerts to `price` (in the share terms of `priceDate`), inside the
 * caller's transaction: the Watchlist's edit of a target price its "also alert me" Alert follows.
 * Checking starts again from the newest close, so it answers that close when it already meets the
 * new price. A fired or missing Alert is left alone (`met: null`).
 */
export function repriceArmedAlert(
	db: SyncDb,
	userId: string,
	id: string,
	{ price, priceDate }: AlertPrice
): { met: Close | null } {
	const existing = alertQueries.findForUser(db, userId, id);
	if (!existing || existing.state !== 'armed') return { met: null };
	const lastCheckedDate = checkFrom(existing.securityId);
	alertQueries.reprice(db, userId, id, { price, priceDate, lastCheckedDate });
	return {
		met: closeAlreadyMeeting(db, { ...existing, price, priceDate, lastCheckedDate })
	};
}

// --- Shown on pages ---

/**
 * Adds `shownPrice`, each Alert's price in the share terms of `asOf(row)`, and `splitAdjusted`,
 * whether a Split since it was set changed it.
 */
function withShownPrice<T extends { securityId: string; price: string; priceDate: string }>(
	rows: T[],
	asOf: (row: T) => string
) {
	const splits = rows.length === 0 ? [] : splitQueries.applied(getDb());
	return rows.map((row) => {
		const own = splits.filter((s) => s.securityId === row.securityId);
		const shown = alertPriceAsOf(row, asOf(row), own);
		return { ...row, shownPrice: shown.toString(), splitAdjusted: !shown.eq(row.price) };
	});
}

/** The user's Alerts for the Alerts page, prices in today's share terms. */
export function alertsForUser(userId: string, today: string) {
	return withShownPrice(alertQueries.listForUser(userId), () => today);
}

/** The user's Alerts the latest Daily update fired (dashboard cards), prices as of the fire. */
export function alertsFiredAtLatestRun(userId: string) {
	return withShownPrice(alertQueries.firedAtLatestRun(userId), (row) => row.firedDate ?? '');
}

// --- The Daily update's alert step and its one combined notification ---

/** An Alert the Daily update fired, as the notification and its log need it. */
type FiredAlert = {
	id: string;
	userId: string;
	securityId: string;
	ticker: string;
	currency: string;
	direction: AlertDirection;
	/** The alert price in the share terms of `firedDate` (split-adjusted). */
	price: string;
	firedDate: string;
	/** The close that met it, as stored (never adjusted). */
	firedClose: string;
};

/** One combined email to the user who owns the fired Alerts: one line per Alert. */
export type AlertEmail = { to: string; name: string; subject: string; lines: string[] };
/** One Fired Alert as a Push Notification; tapping it opens `url` (the Security's page). */
export type AlertPush = PushNotification;

/**
 * The two delivery channels; each is `null` when its env vars aren't set. `push` goes to every
 * device of `userId`, the same owner the email goes to. A send rejects on failure; the step logs
 * it (and so reports it to Sentry) without retrying.
 */
export type AlertNotifier = {
	email: ((message: AlertEmail) => Promise<void>) | null;
	push: ((userId: string, message: AlertPush) => Promise<void>) | null;
};

/**
 * Checks each armed Alert against every stored close after its `lastCheckedDate` (only the newest
 * one when it has none), oldest first, and fires it on the first that meets it. Reads stored data
 * only, so it runs even when the run couldn't fetch. `firedAt` is the run's start. One SQLite
 * transaction: if it throws, nothing is fired, so nothing fired goes unannounced.
 */
export function checkArmedAlerts(firedAt: Date): FiredAlert[] {
	return getDb().transaction((db) => checkAll(db, firedAt));
}

function checkAll(db: SyncDb, firedAt: Date): FiredAlert[] {
	const armed = alertQueries.armed(db);
	if (armed.length === 0) return [];
	const closesBySecurity = priceQueries.closesFor([...new Set(armed.map((a) => a.securityId))]);
	const splits = splitQueries.applied(db);
	const fired: FiredAlert[] = [];

	for (const alert of armed) {
		const closes = closesBySecurity.get(alert.securityId) ?? [];
		const after = alert.lastCheckedDate;
		const unchecked = after === null ? closes.slice(-1) : closes.filter((c) => c.date > after);
		if (unchecked.length === 0) continue;

		const ownSplits = splits.filter((s) => s.securityId === alert.securityId);
		const meeting = unchecked.find((close) => closeMeetsAlert(alert, close, ownSplits));
		if (!meeting) {
			alertQueries.setChecked(db, alert.id, unchecked[unchecked.length - 1].date);
			continue;
		}
		alertQueries.fire(db, alert.id, {
			firedDate: meeting.date,
			firedClose: meeting.close,
			firedAt
		});
		const security = securityQueries.findById(db, alert.securityId);
		const price = alertPriceAsOf(alert, meeting.date, ownSplits);
		fired.push({
			id: alert.id,
			userId: alert.userId,
			securityId: alert.securityId,
			ticker: security?.ticker ?? 'A security',
			currency: security?.currency ?? '',
			direction: alert.direction,
			price: price.toString(),
			firedDate: meeting.date,
			firedClose: meeting.close
		});
	}
	return fired;
}

/** `SHOP closed at $138.50 CAD on Nov 30, 2026 (alert: close at or below $140.00)`. */
function firedLine(alert: FiredAlert): string {
	const direction = ALERT_DIRECTION_LABELS[alert.direction].toLowerCase();
	return (
		`${alert.ticker} closed at $${formatMoney(alert.firedClose)} ${alert.currency} on ` +
		`${formatLocalTimestamp(alert.firedDate)} (alert: ${direction} $${formatMoney(alert.price)})`
	);
}

const firedTitle = (count: number) =>
	count === 1 ? '1 price alert fired' : `${count} price alerts fired`;

/**
 * Sends each owner one email listing their fired Alerts and one push per Alert (tapping it opens
 * the Security); nothing when none fired. Push and email go to the same owners. A failed send is
 * logged as an error (Sentry) and not retried: the Alerts stay fired.
 */
export async function notifyFiredAlerts(fired: FiredAlert[], notifier: AlertNotifier) {
	if (fired.length === 0) return;
	const sorted = fired.toSorted((a, b) => a.ticker.localeCompare(b.ticker));

	for (const userId of new Set(sorted.map((a) => a.userId))) {
		const own = sorted.filter((a) => a.userId === userId);
		if (notifier.email) {
			try {
				const owner = alertQueries.userEmail(userId);
				if (!owner) throw new Error('The fired alerts have no owner');
				await notifier.email({
					to: owner.email,
					name: owner.name,
					subject: `[Sheppakai Invest] ${firedTitle(own.length)}`,
					lines: own.map(firedLine)
				});
			} catch (error) {
				logger.error('Failed to send the price alert email', error, {
					userId,
					alertIds: own.map((a) => a.id)
				});
			}
		}
		if (notifier.push) {
			for (const alert of own) {
				try {
					await notifier.push(userId, {
						title: `${alert.ticker} price alert fired`,
						body: firedLine(alert),
						url: `/securities/${alert.securityId}`,
						tag: `alert-${alert.id}`
					});
				} catch (error) {
					logger.error('Failed to send the price alert push', error, {
						userId,
						alertId: alert.id
					});
				}
			}
		}
	}
}
