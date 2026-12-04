import { dec } from '#lib/decimal.js';

/**
 * The text colour for a signed amount: green above zero, red below, none at zero. Rounds to
 * `places` first, as its formatter does, so a value shown as zero is never coloured: 2 for money,
 * 3 for a fraction shown as a percentage to 1 dp.
 */
export function tone(value: string | null, places = 2): string {
	if (value === null) return '';
	const d = dec(value).round(places);
	if (d.gt(0)) return 'text-emerald-600 dark:text-emerald-400';
	if (d.lt(0)) return 'text-destructive';
	return '';
}
