import { describe, expect, it } from 'vitest';

import { createFakeAdapter } from './fake';

const fake = createFakeAdapter();

async function value<T>(result: Promise<{ kind: string; value?: T }>): Promise<T> {
	const answered = await result;
	if (answered.kind !== 'ok') throw new Error(`expected ok, got ${answered.kind}`);
	return answered.value as T;
}

describe('fake adapter', () => {
	it('finds listings by ticker or name, ignoring case', async () => {
		const byTicker = await value(fake.search('shop'));
		const byName = await value(fake.search('SHOPIFY'));

		expect(byTicker.map((hit) => `${hit.ticker}.${hit.market}`)).toEqual(
			expect.arrayContaining(['SHOP.TSX', 'SHOP.US'])
		);
		expect(byName).toEqual(byTicker);
	});

	it('also lists securities on other markets, for the seam to filter out', async () => {
		const hits = await value(fake.search('vodafone'));

		expect(hits).toEqual([expect.objectContaining({ market: 'LSE', currency: 'GBP' })]);
	});

	it('serves the same weekday closes for the same range every time', async () => {
		const shop = { ticker: 'SHOP', market: 'TSX' } as const;

		// Fri 2026-11-27 to Tue 2026-12-01: no weekend rows.
		const closes = await value(fake.getCloses(shop, '2026-11-27', '2026-12-01'));

		expect(closes.map((row) => row.date)).toEqual(['2026-11-27', '2026-11-30', '2026-12-01']);
		expect(closes.every((row) => /^\d+\.\d{4}$/.test(row.close))).toBe(true);
		expect(await value(fake.getCloses(shop, '2026-11-27', '2026-12-01'))).toEqual(closes);
	});

	it('prices different securities differently', async () => {
		const [shop] = await value(
			fake.getCloses({ ticker: 'SHOP', market: 'TSX' }, '2026-12-01', '2026-12-01')
		);
		const [aapl] = await value(
			fake.getCloses({ ticker: 'AAPL', market: 'US' }, '2026-12-01', '2026-12-01')
		);

		expect(shop.close).not.toBe(aapl.close);
	});

	it('serves a USD/CAD rate for every day, weekends included', async () => {
		const rates = await value(fake.getFxRates('USD', 'CAD', '2026-11-28', '2026-11-30'));

		expect(rates.map((row) => row.date)).toEqual(['2026-11-28', '2026-11-29', '2026-11-30']);
		expect(rates.every((row) => /^1\.\d{6}$/.test(row.rate))).toBe(true);
	});

	it('offers one year of history, like the EODHD free plan', async () => {
		const rates = await value(fake.getFxRates('USD', 'CAD', '2000-01-01', '2026-12-03'));

		expect(rates[0]?.date).toBe('2025-12-03');
		expect(rates.at(-1)?.date).toBe('2026-12-03');
	});

	it('serves splits on or after the since date', async () => {
		const aapl = { ticker: 'AAPL', market: 'US' } as const;

		expect(await value(fake.getSplits(aapl, '2000-01-01'))).toEqual([
			{ exDate: '2014-06-09', numerator: 7, denominator: 1 },
			{ exDate: '2020-08-31', numerator: 4, denominator: 1 }
		]);
		expect(await value(fake.getSplits(aapl, '2020-08-31'))).toEqual([
			{ exDate: '2020-08-31', numerator: 4, denominator: 1 }
		]);
	});
});
