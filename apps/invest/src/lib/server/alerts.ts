import { ALERT_DIRECTION_LABELS, type AlertDirection, alertMet } from '#lib/alerts.js';
import { formatMoney, parseDecimal, PRICE_DP } from '#lib/decimal.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import { getDb } from './db/index';
import { alertQueries, priceQueries, securityQueries, splitQueries } from './db/queries';
import type { SyncDb } from './db/queries/transactions';
import { closeInTermsOf, type HoldingSplit } from './holdings/derive';
import { logger } from './logger';
import { checkTrackedCap, trackedSecurityIds } from './tracked-securities';
import { refuse, type WriteResult } from './write-result';

// Price Alerts (glossary **Alert**, **Armed** / **Fired**). An Alert's price is in the share terms
// of its `priceDate`, the day it was set; a close is compared with it only once both are in the
// terms of the later of the two dates (`closeInTermsOf`), so a Split in between never fires or
// hides one. An armed Alert counts toward the Tracked securities cap; a fired one doesn't.

type Close = { date: string; close: string };

/** Whether `close` meets the Alert, both put in the share terms of the later of their dates. */
function closeMeetsAlert(
	alert: { direction: AlertDirection; price: string; priceDate: string },
	close: Close,
	splits: HoldingSplit[]
): boolean {
	const asOf = close.date > alert.priceDate ? close.date : alert.priceDate;
	const price = closeInTermsOf({ date: alert.priceDate, close: alert.price }, asOf, splits);
	const adjusted = closeInTermsOf(close, asOf, splits);
	return alertMet(alert.direction, price.toString(), adjusted.toString());
}

/** The day before `date` (`YYYY-MM-DD`). */
function dayBefore(date: string): string {
	return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/**
 * Where a newly armed Alert's checking starts: just before the newest stored close, so the next
 * Daily update checks that close and every one after it. `null` with no close stored yet: the
 * run then checks only the newest close it finds (the Backfill brings a year at once).
 */
function checkFrom(securityId: string): string | null {
	const latest = priceQueries.lastCloseDate(securityId);
	return latest === undefined ? null : dayBefore(latest);
}

const splitsOf = (db: SyncDb, securityId: string) =>
	splitQueries.applied(db).filter((s) => s.securityId === securityId);

/** The newest stored close, if it already meets the Alert (the met-at-creation warning). */
function metNow(
	db: SyncDb,
	alert: { securityId: string; direction: AlertDirection; price: string; priceDate: string }
): Close | null {
	const latest = priceQueries.recentCloses([alert.securityId]).get(alert.securityId)?.[0];
	if (!latest) return null;
	return closeMeetsAlert(alert, latest, splitsOf(db, alert.securityId)) ? latest : null;
}

export type AlertChange =
	| {
			kind: 'create';
			values: { securityId: string; direction: AlertDirection; price: string };
	  }
	| { kind: 'rearm' | 'delete'; id: string };

/** A write's answer; `met` is the stored close an armed Alert already meets, if any. */
type AlertWriteResult = { ok: true; met: Close | null } | Exclude<WriteResult, { ok: true }>;

/**
 * Creates, re-arms or deletes one of the user's Alerts. Creating or re-arming is refused when it
 * would start tracking one Security too many. Either one already met by the newest close still
 * saves, and answers that close so the page can warn; the next Daily update fires it.
 */
export function writeAlert(
	userId: string,
	change: AlertChange,
	{ maxTracked, today }: { maxTracked: number; today: string }
): AlertWriteResult {
	return getDb().transaction((db) => {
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
		const before = trackedSecurityIds(db);
		const cap = checkTrackedCap({
			before,
			after: new Set([...before, securityId]),
			max: maxTracked
		});
		if (!cap.ok) return refuse(409, cap.reason);

		if (existing) {
			alertQueries.rearm(db, userId, existing.id, checkFrom(securityId));
			return { ok: true, met: metNow(db, existing) };
		}
		if (!values) return refuse(404, 'That alert no longer exists. Refresh the page.');
		const price = parseDecimal(values.price, PRICE_DP);
		if (price === null) throw new Error(`Unvalidated price reached the write: "${values.price}"`);
		const alert = {
			userId,
			securityId,
			direction: values.direction,
			price,
			priceDate: today,
			lastCheckedDate: checkFrom(securityId)
		};
		alertQueries.insert(db, alert);
		return { ok: true, met: metNow(db, alert) };
	});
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
		const date = asOf(row) > row.priceDate ? asOf(row) : row.priceDate;
		const shown = closeInTermsOf({ date: row.priceDate, close: row.price }, date, own);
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
export type AlertPush = { title: string; message: string };

/**
 * The two delivery channels; each is `null` when its env vars aren't set. A send rejects on
 * failure; the step logs it (and so reports it to Sentry) without retrying.
 */
export type AlertNotifier = {
	email: ((message: AlertEmail) => Promise<void>) | null;
	push: ((message: AlertPush) => Promise<void>) | null;
};

/**
 * Checks each armed Alert against every stored close after its `lastCheckedDate` (only the newest
 * one when it has none), oldest first, and fires it on the first that meets it. Reads stored data
 * only, so it runs even when the run couldn't fetch. `firedAt` is the run's start.
 */
export function checkArmedAlerts(firedAt: Date): FiredAlert[] {
	const db = getDb();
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
			alertQueries.setChecked(alert.id, unchecked[unchecked.length - 1].date);
			continue;
		}
		alertQueries.fire(alert.id, { firedDate: meeting.date, firedClose: meeting.close, firedAt });
		const security = securityQueries.findById(db, alert.securityId);
		const asOf = meeting.date > alert.priceDate ? meeting.date : alert.priceDate;
		const price = closeInTermsOf({ date: alert.priceDate, close: alert.price }, asOf, ownSplits);
		fired.push({
			id: alert.id,
			userId: alert.userId,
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
 * Sends one email per owner and one push listing every Alert the run fired; nothing when none
 * did. A failed send is logged as an error (Sentry) and not retried: the Alerts stay fired.
 */
export async function notifyFiredAlerts(fired: FiredAlert[], notifier: AlertNotifier) {
	if (fired.length === 0) return;
	const sorted = fired.toSorted((a, b) => a.ticker.localeCompare(b.ticker));

	if (notifier.email) {
		for (const userId of new Set(sorted.map((a) => a.userId))) {
			const own = sorted.filter((a) => a.userId === userId);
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
	}
	if (notifier.push) {
		try {
			await notifier.push({
				title: firedTitle(sorted.length),
				message: sorted.map(firedLine).join('\n')
			});
		} catch (error) {
			logger.error('Failed to send the price alert push', error, {
				alertIds: sorted.map((a) => a.id)
			});
		}
	}
}
