import { dec } from '#lib/decimal.js';

/** The text colour for a signed amount: green above zero, red below, none at zero. */
export function tone(value: string | null): string {
	if (value === null) return '';
	const d = dec(value);
	if (d.gt(0)) return 'text-emerald-600 dark:text-emerald-400';
	if (d.lt(0)) return 'text-destructive';
	return '';
}
