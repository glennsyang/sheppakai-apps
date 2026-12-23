import { getMondayOf, weekdayIndex } from '#lib/dates.js';

/**
 * Uses the browser's clock once mounted: the server may sit in another time zone. Call during
 * component initialisation.
 */
export function trackToday(
	weekStartDate: () => string,
	serverGuess: () => number | null = () => null
) {
	let now = $state<Date | null>(null);
	$effect(() => {
		now = new Date();
	});

	return {
		get index(): number | null {
			if (!now) return serverGuess();
			return getMondayOf(now) === weekStartDate() ? weekdayIndex(now) : null;
		}
	};
}
