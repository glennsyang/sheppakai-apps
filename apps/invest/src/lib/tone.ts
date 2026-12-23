import { dec } from '#lib/decimal.js';

/** Rounds first, as the formatter does, so a value shown as zero is never coloured. */
export function tone(value: string | null, places = 2): string {
	if (value === null) return '';
	const d = dec(value).round(places);
	if (d.gt(0)) return 'text-positive';
	if (d.lt(0)) return 'text-destructive';
	return '';
}
