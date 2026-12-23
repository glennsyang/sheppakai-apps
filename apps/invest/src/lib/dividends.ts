import { type Decimal, ZERO } from './decimal';

const CHART_MONTHS = 6;
const TRAILING_MONTHS = 12;

type DividendCad = { date: string; cad: string };

type DividendSummary = {
	months: { month: string; cad: string }[];
	thisYear: string;
	last12Months: string;
};

function monthsBefore(month: string, back: number) {
	const [year, m] = month.split('-').map(Number);
	const index = year * 12 + (m - 1) - back;
	return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function summarizeDividends(dividends: DividendCad[], today: string): DividendSummary {
	const thisMonth = today.slice(0, 7);
	const thisYear = today.slice(0, 4);
	const trailingStart = monthsBefore(thisMonth, TRAILING_MONTHS - 1);

	const byMonth = new Map<string, Decimal>();
	let yearTotal = ZERO;
	let trailingTotal = ZERO;
	for (const d of dividends) {
		const month = d.date.slice(0, 7);
		if (month > thisMonth) continue;
		byMonth.set(month, (byMonth.get(month) ?? ZERO).plus(d.cad));
		if (month.startsWith(thisYear)) yearTotal = yearTotal.plus(d.cad);
		if (month >= trailingStart) trailingTotal = trailingTotal.plus(d.cad);
	}

	const months = Array.from({ length: CHART_MONTHS }, (_, i) => {
		const month = monthsBefore(thisMonth, CHART_MONTHS - 1 - i);
		return { month, cad: (byMonth.get(month) ?? ZERO).toString() };
	});
	return { months, thisYear: yearTotal.toString(), last12Months: trailingTotal.toString() };
}
