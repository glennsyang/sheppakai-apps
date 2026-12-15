import { describe, expect, it } from 'vitest';

import { createEodhdAdapter } from './eodhd';
import eodUsdcad from './fixtures/eodhd/eod_usdcad.json';
import eodVti from './fixtures/eodhd/eod_vti.json';
import eodXeqt from './fixtures/eodhd/eod_xeqt.json';
import searchXeqt from './fixtures/eodhd/search_xeqt.json';
import splitsAapl from './fixtures/eodhd/splits_aapl.json';
import { createMarketData } from './seam';

// Payloads in fixtures/eodhd were recorded from EODHD on 2026-11-30 (research branch
// `research/eodhd-sample-payloads`). Nothing here reaches the network.

const API_KEY = 'test-key-1234';

type Reply = { status?: number; body?: unknown } | Error;

/** A fetch that answers every request with `reply` and remembers the URLs it was asked for. */
function fakeFetch(reply: Reply) {
	const urls: URL[] = [];
	const fetch = async (input: string | URL | Request) => {
		urls.push(new URL(input instanceof Request ? input.url : input));
		if (reply instanceof Error) throw reply;
		const status = reply.status ?? 200;
		const body = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body);
		return new Response(body, { status });
	};
	return { fetch, urls };
}

function adapterFor(reply: Reply) {
	const { fetch, urls } = fakeFetch(reply);
	return { eodhd: createEodhdAdapter({ apiKey: API_KEY, fetch }), urls };
}

describe('EODHD adapter', () => {
	describe('getCloses', () => {
		it('parses raw closes for a TSX security from the recorded payload', async () => {
			const { eodhd, urls } = adapterFor({ body: eodXeqt });

			const result = await eodhd.getCloses(
				{ ticker: 'XEQT', market: 'TSX' },
				'2026-11-16',
				'2026-11-28'
			);

			expect(result.kind).toBe('ok');
			if (result.kind !== 'ok') return;
			expect(result.value).toHaveLength(10);
			expect(result.value[0]).toEqual({ date: '2026-11-16', close: '44.86' });
			expect(result.value.at(-1)).toEqual({ date: '2026-11-27', close: '43.98' });

			const [url] = urls;
			expect(url.origin + url.pathname).toBe('https://eodhd.com/api/eod/XEQT.TO');
			expect(url.searchParams.get('from')).toBe('2026-11-16');
			expect(url.searchParams.get('to')).toBe('2026-11-28');
			expect(url.searchParams.get('fmt')).toBe('json');
			expect(url.searchParams.get('api_token')).toBe(API_KEY);
		});

		it('keeps a US series as served, with no row on a US holiday', async () => {
			const { eodhd, urls } = adapterFor({ body: eodVti });

			const result = await eodhd.getCloses(
				{ ticker: 'VTI', market: 'US' },
				'2026-11-16',
				'2026-11-28'
			);

			expect(urls[0].pathname).toBe('/api/eod/VTI.US');
			expect(result.kind).toBe('ok');
			if (result.kind !== 'ok') return;
			// 2026-11-26 is US Thanksgiving.
			expect(result.value.map((row) => row.date)).not.toContain('2026-11-26');
			expect(result.value).toContainEqual({ date: '2026-11-20', close: '340.02' });
		});

		it.each([
			[{ ticker: 'SHOP', market: 'TSX' } as const, '/api/eod/SHOP.TO'],
			[{ ticker: 'BRK.B', market: 'US' } as const, '/api/eod/BRK-B.US'],
			[{ ticker: 'RCI.B', market: 'TSX' } as const, '/api/eod/RCI-B.TO']
		])('derives the EODHD symbol for %o', async (security, path) => {
			const { eodhd, urls } = adapterFor({ body: [] });

			await eodhd.getCloses(security, '2026-11-16', '2026-11-28');

			expect(urls[0].pathname).toBe(path);
		});
	});

	describe('search', () => {
		it('maps the recorded XEQT hit onto a TSX ETF', async () => {
			const { eodhd, urls } = adapterFor({ body: searchXeqt });

			const result = await eodhd.search('XEQT');

			expect(urls[0].pathname).toBe('/api/search/XEQT');
			expect(urls[0].searchParams.get('fmt')).toBe('json');
			expect(urls[0].searchParams.get('limit')).toBe('50');
			expect(result).toEqual({
				kind: 'ok',
				value: [
					{
						ticker: 'XEQT',
						market: 'TSX',
						name: 'iShares Core Equity Portfolio',
						type: 'etf',
						currency: 'CAD',
						isin: 'CA46436D1087'
					}
				]
			});
		});

		it('keeps only TSX / US listings in CAD / USD, with dotted tickers restored', async () => {
			// Hand-written in the recorded shape: the free plan's recordings have only one hit.
			const hit = {
				Country: 'USA',
				isPrimary: true,
				previousClose: 1,
				previousCloseDate: '2026-11-30'
			};
			const { eodhd } = adapterFor({
				body: [
					{
						...hit,
						Code: 'BRK-B',
						Exchange: 'US',
						Name: 'Berkshire Hathaway Inc',
						Type: 'Common Stock',
						Currency: 'USD',
						ISIN: 'US0846707026'
					},
					{
						...hit,
						Code: 'SHOP',
						Exchange: 'TO',
						Name: 'Shopify Inc',
						Type: 'Common Stock',
						Currency: 'CAD',
						ISIN: ''
					},
					{
						...hit,
						Code: 'VOD',
						Exchange: 'LSE',
						Name: 'Vodafone Group PLC',
						Type: 'Common Stock',
						Currency: 'GBP',
						ISIN: 'GB00BH4HKS39'
					},
					{
						...hit,
						Code: 'BBB',
						Exchange: 'V',
						Name: 'TSX Venture listing',
						Type: 'Common Stock',
						Currency: 'CAD',
						ISIN: null
					},
					{
						...hit,
						Code: 'BMW',
						Exchange: 'US',
						Name: 'Euro-quoted listing',
						Type: 'Common Stock',
						Currency: 'EUR',
						ISIN: null
					}
				]
			});

			const result = await eodhd.search('b');

			expect(result).toEqual({
				kind: 'ok',
				value: [
					{
						ticker: 'BRK.B',
						market: 'US',
						name: 'Berkshire Hathaway Inc',
						type: 'stock',
						currency: 'USD',
						isin: 'US0846707026'
					},
					{
						ticker: 'SHOP',
						market: 'TSX',
						name: 'Shopify Inc',
						type: 'stock',
						currency: 'CAD',
						isin: null
					}
				]
			});
		});

		it('escapes the query into the path', async () => {
			const { eodhd, urls } = adapterFor({ body: [] });

			await eodhd.search('royal bank/ca');

			expect(urls[0].pathname).toBe('/api/search/royal%20bank%2Fca');
		});
	});

	describe('getFxRates', () => {
		it('reads USD/CAD from USDCAD.FOREX, weekend rows included', async () => {
			const { eodhd, urls } = adapterFor({ body: eodUsdcad });

			const result = await eodhd.getFxRates('USD', 'CAD', '2026-11-16', '2026-11-28');

			expect(urls[0].pathname).toBe('/api/eod/USDCAD.FOREX');
			expect(urls[0].searchParams.get('from')).toBe('2026-11-16');
			expect(urls[0].searchParams.get('to')).toBe('2026-11-28');
			expect(urls[0].searchParams.get('fmt')).toBe('json');
			expect(result.kind).toBe('ok');
			if (result.kind !== 'ok') return;
			expect(result.value).toHaveLength(11);
			expect(result.value[0]).toEqual({ date: '2026-11-16', rate: '1.42985' });
			// Sunday.
			expect(result.value).toContainEqual({ date: '2026-11-22', rate: '1.4343' });
		});
	});

	describe('failures', () => {
		const xeqt = { ticker: 'XEQT', market: 'TSX' } as const;

		it.each([
			[401, 'authFailed'],
			[402, 'rateLimited'],
			[429, 'rateLimited'],
			[403, 'notSupported'],
			// EODHD answers 404 "Ticker Not Found." for an unknown symbol: retrying won't help.
			[404, 'notSupported'],
			[500, 'unavailable'],
			[503, 'unavailable']
		])('maps HTTP %i to %s', async (status, kind) => {
			const { eodhd } = adapterFor({ status, body: `Error for ${API_KEY}` });

			const result = await eodhd.getCloses(xeqt, '2026-11-16', '2026-11-28');

			expect(result.kind).toBe(kind);
			expect(JSON.stringify(result)).not.toContain(API_KEY);
		});

		it('maps the same status the same way for every operation', async () => {
			const { eodhd } = adapterFor({ status: 401, body: 'Unauthenticated' });

			const results = await Promise.all([
				eodhd.search('XEQT'),
				eodhd.getCloses(xeqt, '2026-11-16', '2026-11-28'),
				eodhd.getFxRates('USD', 'CAD', '2026-11-16', '2026-11-28'),
				eodhd.getSplits(xeqt, '2000-01-01')
			]);

			expect(results.map((result) => result.kind)).toEqual(Array(4).fill('authFailed'));
		});

		it('answers unavailable on a network error, without leaking the key', async () => {
			const { eodhd } = adapterFor(
				new TypeError(`fetch failed: https://eodhd.com/api/eod/XEQT.TO?api_token=${API_KEY}`)
			);

			const result = await eodhd.getCloses(xeqt, '2026-11-16', '2026-11-28');

			expect(result.kind).toBe('unavailable');
			expect(JSON.stringify(result)).not.toContain(API_KEY);
		});

		it('answers unavailable for a JSON body that is not a list', async () => {
			const { eodhd } = adapterFor({ body: { code: 200, message: 'Not a list' } });

			const result = await eodhd.getCloses(xeqt, '2026-11-16', '2026-11-28');

			expect(result.kind).toBe('unavailable');
		});

		it('answers unavailable for a body that is not JSON', async () => {
			const { eodhd } = adapterFor({ body: '<html>maintenance</html>' });

			const result = await eodhd.getCloses(xeqt, '2026-11-16', '2026-11-28');

			expect(result.kind).toBe('unavailable');
		});
	});

	describe('behind the seam', () => {
		/** An in-memory per-provider, per-day counter, standing in for `provider_call_count`. */
		function memoryCounter() {
			const counts = new Map<string, number>();
			return {
				async used(provider: string, day: string) {
					return counts.get(`${provider} ${day}`) ?? 0;
				},
				async reserve(provider: string, day: string, limit: number) {
					const used = counts.get(`${provider} ${day}`) ?? 0;
					if (used >= limit) return false;
					counts.set(`${provider} ${day}`, used + 1);
					return true;
				}
			};
		}

		it('spends one call from the local budget per request and stops at the limit', async () => {
			const { fetch, urls } = fakeFetch({ body: eodXeqt });
			const marketData = createMarketData({
				adapter: createEodhdAdapter({ apiKey: API_KEY, fetch }),
				dailyLimit: 2,
				counter: memoryCounter(),
				now: () => new Date('2026-12-03T12:00:00Z')
			});
			const xeqt = { ticker: 'XEQT', market: 'TSX' } as const;

			const first = await marketData.getCloses(xeqt, '2026-11-16', '2026-11-28');
			const second = await marketData.getFxRates('USD', 'CAD', '2026-11-16', '2026-11-28');
			const third = await marketData.getSplits(xeqt, '2000-01-01');

			expect([first.kind, second.kind, third.kind]).toEqual(['ok', 'ok', 'rateLimited']);
			expect(urls).toHaveLength(2);
			expect(await marketData.callsLeft()).toBe(0);
		});
	});

	describe('getSplits', () => {
		it('parses split ratio strings into numerator and denominator', async () => {
			const { eodhd, urls } = adapterFor({ body: splitsAapl });

			const result = await eodhd.getSplits({ ticker: 'AAPL', market: 'US' }, '2000-01-01');

			expect(urls[0].pathname).toBe('/api/splits/AAPL.US');
			expect(urls[0].searchParams.get('from')).toBe('2000-01-01');
			expect(urls[0].searchParams.get('fmt')).toBe('json');
			expect(result).toEqual({
				kind: 'ok',
				value: [
					{ exDate: '2000-06-21', numerator: 2, denominator: 1 },
					{ exDate: '2005-02-28', numerator: 2, denominator: 1 },
					{ exDate: '2014-06-09', numerator: 7, denominator: 1 },
					{ exDate: '2020-08-31', numerator: 4, denominator: 1 }
				]
			});
		});

		it('reads a reverse split', async () => {
			const { eodhd } = adapterFor({ body: [{ date: '2024-05-01', split: '1.000000/10.000000' }] });

			const result = await eodhd.getSplits({ ticker: 'XEQT', market: 'TSX' }, '2024-01-01');

			expect(result).toEqual({
				kind: 'ok',
				value: [{ exDate: '2024-05-01', numerator: 1, denominator: 10 }]
			});
		});

		it('answers unavailable for a split string it cannot read', async () => {
			const { eodhd } = adapterFor({ body: [{ date: '2020-08-31', split: 'four for one' }] });

			const result = await eodhd.getSplits({ ticker: 'AAPL', market: 'US' }, '2000-01-01');

			expect(result.kind).toBe('unavailable');
		});
	});
});
