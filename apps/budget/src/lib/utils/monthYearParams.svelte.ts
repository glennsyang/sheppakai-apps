import { goto } from '$app/navigation';
import { page } from '$app/state';

import { getCurrentAppMonthYear, parseMonthParam, parseYearParam } from './dates';

/** Call during component initialisation: it creates `$derived` state. */
export function useMonthYearParams(basePath: string) {
	const { month: defaultMonth, year: defaultYear } = getCurrentAppMonthYear();

	const month = $derived(parseMonthParam(page.url.searchParams.get('month'), defaultMonth));
	const year = $derived(parseYearParam(page.url.searchParams.get('year'), defaultYear));

	function navigate(nextMonth: number | string, nextYear: number) {
		void goto(`${basePath}?month=${nextMonth}&year=${nextYear}`, {
			replace: true,
			reset: false
		});
	}

	return {
		get month() {
			return month;
		},
		get year() {
			return year;
		},
		onMonthYearChange(nextMonth: number, nextYear: number) {
			navigate(nextMonth, nextYear);
		},
		onMonthJump(nextMonth: string | undefined) {
			if (nextMonth) {
				navigate(nextMonth, year);
			}
		}
	};
}
