import { dec } from './decimal';

// Price Alerts (glossary **Alert**, **Armed** / **Fired**), shared by the schema, the form schema,
// the Daily update and the pages.

/** Close at or above, or at or below, the alert price. */
export const ALERT_DIRECTIONS = ['at_or_above', 'at_or_below'] as const;
export type AlertDirection = (typeof ALERT_DIRECTIONS)[number];

/** An armed Alert is checked at each Daily update; a fired one isn't, until it is re-armed. */
export const ALERT_STATES = ['armed', 'fired'] as const;

export const ALERT_DIRECTION_LABELS: Record<AlertDirection, string> = {
	at_or_above: 'Close at or above',
	at_or_below: 'Close at or below'
};

/** Whether `close` meets the Alert; both are decimal strings in the same share terms. */
export function alertMet(direction: AlertDirection, price: string, close: string): boolean {
	return direction === 'at_or_above' ? dec(close).gte(dec(price)) : dec(close).lte(dec(price));
}
