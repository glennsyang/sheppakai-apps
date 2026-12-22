import { dec, parseDecimal, PRICE_DP } from '#lib/decimal.js';

import { type AlertWriteResult, applyAlertChange, repriceArmedAlert } from './alerts';
import { getDb } from './db/index';
import { priceQueries, securityQueries, splitQueries, watchlistQueries } from './db/queries';
import type { SyncDb } from './db/queries/transactions';
import { closeInTermsOf, type HoldingSplit } from './holdings/derive';
import { refuseOverTrackedCap } from './tracked-securities';
import { refuse } from './write-result';

// The glossary **Watchlist**: Securities the user is considering buying, one entry per Security,
// with an optional **Target price** and note. Each entry keeps the close when it was added (its
// baseline, for "change since added"). The target price is in the share terms of the day it was
// set and the baseline in those of its own date; both are split-adjusted to the latest close's
// terms when shown (`closeInTermsOf`), never rewritten. An entry counts toward the Tracked
// securities cap.

type Close = { date: string; close: string };

/** A stored price with the day whose share terms it is in, or `null` when either is missing. */
const datedPrice = (close: string | null, date: string | null): Close | null =>
	close === null || date === null ? null : { date, close };

/** What the add and edit forms send; `targetPrice` and `note` are `''` when left blank. */
export type WatchValues = {
	securityId: string;
	targetPrice: string;
	note: string;
	/** Also arm a *close at or below* Alert at the target price. */
	alsoAlert: boolean;
};

export type WatchChange =
	| { kind: 'create'; values: WatchValues }
	/** A value left out stays as stored. */
	| { kind: 'update'; id: string; values: Partial<Pick<WatchValues, 'targetPrice' | 'note'>> }
	| { kind: 'delete'; id: string };

/**
 * The close when added: the newest close on or before `addedDate`, or, when the Security's
 * history starts later, its first close. `null` with no close stored.
 */
function baselineFrom(closes: Close[], addedDate: string): Close | null {
	const onOrBefore = closes.filter((c) => c.date <= addedDate);
	return onOrBefore.at(-1) ?? closes[0] ?? null;
}

const blankToNull = (value: string) => (value.trim() === '' ? null : value.trim());

function parsePrice(value: string): string | null {
	const text = blankToNull(value);
	if (text === null) return null;
	const price = parseDecimal(text, PRICE_DP);
	if (price === null) throw new Error(`Unvalidated target price reached the write: "${value}"`);
	return price;
}

/**
 * The share terms prices are shown and typed in: those of the Security's latest close (today's
 * with none), like the closes the Watchlist tab shows beside them.
 */
const termsDate = (securityId: string, today: string) =>
	priceQueries.lastCloseDate(securityId) ?? today;

const splitsOf = (db: SyncDb, securityId: string) =>
	splitQueries.applied(db).filter((s) => s.securityId === securityId);

/**
 * Adds, edits or removes one of the user's Watchlist entries. Adding is refused when the Security
 * is already watched or when it would start tracking one Security too many; with "also alert me"
 * it arms the matching Alert in the same transaction. A target price typed in is in the share terms
 * of the latest close (`termsDate`); editing one but leaving it as shown keeps the stored one.
 */
export function writeWatch(
	userId: string,
	change: WatchChange,
	{ maxTracked, today }: { maxTracked: number; today: string }
): AlertWriteResult {
	return getDb().transaction((db) => {
		if (change.kind !== 'create') {
			const existing = watchlistQueries.findForUser(db, userId, change.id);
			if (!existing) return refuse(404, 'That watchlist entry no longer exists.');
			if (change.kind === 'delete') {
				watchlistQueries.delete(db, userId, change.id);
				return { ok: true, id: change.id, met: null };
			}
			const { targetPrice: typed, note } = change.values;
			const target = typed === undefined ? null : parsePrice(typed);
			const asOf = termsDate(existing.securityId, today);
			const stored = datedPrice(existing.targetPrice, existing.targetPriceDate);
			const shown =
				stored === null ? null : closeInTermsOf(stored, asOf, splitsOf(db, existing.securityId));
			const unchanged =
				typed === undefined ||
				(target === null ? shown === null : shown !== null && shown.eq(dec(target)));
			watchlistQueries.update(db, userId, change.id, {
				targetPrice: unchanged ? existing.targetPrice : target,
				targetPriceDate: unchanged ? existing.targetPriceDate : target === null ? null : asOf,
				note: note === undefined ? existing.note : blankToNull(note)
			});
			// The "also alert me" Alert follows a new target while armed; a cleared target leaves
			// it where it is.
			if (unchanged || target === null || existing.alertId === null) {
				return { ok: true, id: existing.id, met: null };
			}
			const { met } = repriceArmedAlert(db, userId, existing.alertId, {
				price: target,
				priceDate: asOf
			});
			return { ok: true, id: existing.id, met };
		}

		const { securityId, alsoAlert } = change.values;
		if (!securityQueries.findById(db, securityId)) {
			return refuse(404, 'That security no longer exists.');
		}
		if (watchlistQueries.findBySecurity(db, userId, securityId)) {
			return refuse(409, 'That security is already on your watchlist.', 'already_watched');
		}
		const overCap = refuseOverTrackedCap(db, securityId, maxTracked);
		if (overCap) return overCap;

		const targetPrice = parsePrice(change.values.targetPrice);
		const targetPriceDate = targetPrice === null ? null : termsDate(securityId, today);
		const baseline = baselineFrom(priceQueries.closes(securityId), today);
		// The Alert first, so the entry can keep its id. The cap check just passed for this same
		// Security, so the Alert's own checks can't refuse; if one ever does, throwing rolls the
		// whole write back.
		const alert =
			alsoAlert && targetPrice !== null && targetPriceDate !== null
				? applyAlertChange(
						db,
						userId,
						{
							kind: 'create',
							// The target's own share terms, so the Alert and the target are the same price.
							values: {
								securityId,
								direction: 'at_or_below',
								price: targetPrice,
								priceDate: targetPriceDate
							}
						},
						{ maxTracked, today }
					)
				: null;
		if (alert && !alert.ok) throw new Error(`The watchlist's alert was refused: ${alert.text}`);

		const id = watchlistQueries.insert(db, {
			userId,
			securityId,
			targetPrice,
			targetPriceDate,
			note: blankToNull(change.values.note),
			addedDate: today,
			baselineDate: baseline?.date ?? null,
			baselineClose: baseline?.close ?? null,
			alertId: alert?.id ?? null
		});
		return { ok: true, id, met: alert?.met ?? null };
	});
}

/**
 * Fills the baseline of every entry added before its Security had a close. Run after closes
 * arrive: by the Backfill on pick and by the Daily update.
 */
export function fillWatchBaselines(): void {
	getDb().transaction((db) => {
		const waiting = watchlistQueries.withoutBaseline(db);
		if (waiting.length === 0) return;
		const closes = priceQueries.closesFor([...new Set(waiting.map((e) => e.securityId))]);
		for (const entry of waiting) {
			const baseline = baselineFrom(closes.get(entry.securityId) ?? [], entry.addedDate);
			if (!baseline) continue;
			watchlistQueries.setBaseline(db, entry.id, {
				baselineDate: baseline.date,
				baselineClose: baseline.close
			});
		}
	});
}

// --- Shown on the dashboard's Watchlist tab ---

/** A stored price put in the share terms of `asOf`, and whether a Split since changed it. */
function adjusted(price: Close | null, asOf: string, splits: HoldingSplit[]) {
	if (price === null) return { shown: null, splitAdjusted: false };
	const shown = closeInTermsOf(price, asOf, splits);
	return { shown: shown.toString(), splitAdjusted: !shown.eq(dec(price.close)) };
}

/**
 * The user's Watchlist for the dashboard's tab. Each row adds its latest close (`null`: awaiting
 * price) and, in that close's share terms (today's with none), its baseline and target price,
 * the change since added (amount and fraction) and the target's distance from the close.
 */
export function watchlistForUser(userId: string, today: string) {
	const entries = watchlistQueries.listForUser(userId);
	if (entries.length === 0) return [];
	const splits = splitQueries.applied(getDb());
	const latest = priceQueries.recentCloses(entries.map((e) => e.securityId));

	return entries.map((entry) => {
		const own = splits.filter((s) => s.securityId === entry.securityId);
		const latestClose = latest.get(entry.securityId)?.[0] ?? null;
		const asOf = latestClose?.date ?? today;
		const baseline = adjusted(datedPrice(entry.baselineClose, entry.baselineDate), asOf, own);
		const target = adjusted(datedPrice(entry.targetPrice, entry.targetPriceDate), asOf, own);
		const close = latestClose ? dec(latestClose.close) : null;
		const base = baseline.shown === null ? null : dec(baseline.shown);
		const canCompare = close !== null && base !== null && !base.eq(0);

		return {
			...entry,
			latestClose,
			shownBaseline: baseline.shown,
			shownTarget: target.shown,
			baselineSplitAdjusted: baseline.splitAdjusted,
			targetSplitAdjusted: target.splitAdjusted,
			changeSinceAdded: canCompare ? close.minus(base).toString() : null,
			changeSinceAddedPct: canCompare ? close.div(base).minus(1).toString() : null,
			targetDistancePct:
				close !== null && target.shown !== null && !close.eq(0)
					? dec(target.shown).div(close).minus(1).toString()
					: null
		};
	});
}

export type WatchlistRow = ReturnType<typeof watchlistForUser>[number];
