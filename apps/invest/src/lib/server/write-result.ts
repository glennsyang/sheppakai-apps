/**
 * Why a write was refused with a 409. The external API answers these as `error.reason`
 * (docs/API.md), so renaming one breaks its callers.
 */
type RefusalReason =
	| 'already_armed'
	| 'already_watched'
	| 'before_cash_start'
	| 'below_zero'
	| 'cash_not_countable'
	| 'cash_start_set'
	| 'duplicate'
	| 'has_cash_transactions'
	| 'has_transactions'
	| 'no_cash_start'
	| 'no_fx_rate'
	| 'no_prior_buy'
	| 'not_pending'
	| 'split_exists'
	| 'tracked_cap'
	| 'type_change';

/** `text` is shown to the user. Only the Brokerage import, which has no API, leaves out `reason`. */
export type Refusal = {
	ok: false;
	status: 404 | 409;
	text: string;
	reason?: RefusalReason | undefined;
};

/** A guarded write's answer: done, or refused with a status and a reason for the user. */
export type WriteResult = { ok: true } | Refusal;

/** `WriteResult` for a write to one record: the id it was saved (or deleted) under. */
export type SavedResult = { ok: true; id: string } | Refusal;

export const refuse = (status: 404 | 409, text: string, reason?: RefusalReason): Refusal => ({
	ok: false,
	status,
	text,
	reason
});

/**
 * A refusal as a page shows it: when the record is gone or has moved on, the page is out of date,
 * so it says to refresh. The API answers `text` alone.
 */
export function pageText({ status, text, reason }: Refusal): string {
	const stale = status === 404 || reason === 'not_pending' || reason === 'already_armed';
	return stale ? `${text} Refresh the page.` : text;
}
