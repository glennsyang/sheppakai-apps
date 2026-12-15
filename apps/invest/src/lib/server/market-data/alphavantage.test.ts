import { describe, expect, it } from 'vitest';

import { createAlphaVantageAdapter } from './alphavantage';
import { createEodhdAdapter } from './eodhd';
import dailyVti from './fixtures/alphavantage/daily_vti.json';
import dailyXeqt from './fixtures/alphavantage/daily_xeqt_trt.json';
import errUnknownSymbol from './fixtures/alphavantage/err_unknown_symbol.json';
import fxUsdcad from './fixtures/alphavantage/fx_usdcad.json';
import searchXeqt from './fixtures/alphavantage/search_xeqt.json';
import splitsAapl from './fixtures/alphavantage/splits_aapl.json';
import splitsShopTrt from './fixtures/alphavantage/splits_shop_trt.json';
import eodhdSearchXeqt from './fixtures/eodhd/search_xeqt.json';
import { createMarketData } from './seam';

// Payloads in fixtures/alphavantage were recorded from Alpha Vantage's free plan on 2026-12-14
// (research branch `research/alphavantage-sample-payloads`). Nothing here reaches the network.

const API_KEY = 'av-test-key-5678';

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
	return { av: createAlphaVantageAdapter({ apiKey: API_KEY, fetch, minIntervalMs: 0 }), urls };
}

describe('Alpha Vantage adapter', () => {
	describe('getCloses', () => {
		it('reads raw closes for a TSX security from TICKER.TRT, oldest first, within the range', async () => {
			const { av, urls } = adapterFor({ body: dailyXeqt });

			const result = await av.getCloses(
				{ ticker: 'XEQT', market: 'TSX' },
				'2026-12-03',
				'2026-12-09'
			);

			expect(result).toEqual({
				kind: 'ok',
				value: [
					{ date: '2026-12-03', close: '44.76' },
					{ date: '2026-12-04', close: '44.25' },
					{ date: '2026-12-07', close: '44.02' },
					{ date: '2026-12-08', close: '44.165' },
					{ date: '2026-12-09', close: '44.42' }
				]
			});
			const [url] = urls;
			expect(url.origin + url.pathname).toBe('https://www.alphavantage.co/query');
			expect(url.searchParams.get('function')).toBe('TIME_SERIES_DAILY');
			expect(url.searchParams.get('symbol')).toBe('XEQT.TRT');
			expect(url.searchParams.get('outputsize')).toBe('compact');
			expect(url.searchParams.get('apikey')).toBe(API_KEY);
		});

		it('reads a US security from the bare ticker, with no row on a US holiday', async () => {
			const { av, urls } = adapterFor({ body: dailyVti });

			const result = await av.getCloses(
				{ ticker: 'VTI', market: 'US' },
				'2026-11-20',
				'2026-11-27'
			);

			expect(urls[0].searchParams.get('symbol')).toBe('VTI');
			// 2026-11-26 is US Thanksgiving.
			expect(result).toEqual({
				kind: 'ok',
				value: [
					{ date: '2026-11-20', close: '340.02' },
					{ date: '2026-11-23', close: '355.27' },
					{ date: '2026-11-24', close: '353.84' },
					{ date: '2026-11-25', close: '353.2' },
					{ date: '2026-11-27', close: '359.4' }
				]
			});
		});

		it.each([
			[{ ticker: 'SHOP', market: 'TSX' } as const, 'SHOP.TRT'],
			[{ ticker: 'BRK.B', market: 'US' } as const, 'BRK-B'],
			[{ ticker: 'RCI.B', market: 'TSX' } as const, 'RCI-B.TRT']
		])('derives the Alpha Vantage symbol for %o', async (security, expected) => {
			const { av, urls } = adapterFor({ body: dailyXeqt });

			await av.getCloses(security, '2026-12-03', '2026-12-09');

			expect(urls[0].searchParams.get('symbol')).toBe(expected);
		});

		it('answers notSupported for a catch-up older than the compact series, rather than leave a gap', async () => {
			const { av } = adapterFor({ body: dailyXeqt });

			// The recorded series starts 2026-07-23.
			const result = await av.getCloses(
				{ ticker: 'XEQT', market: 'TSX' },
				'2026-07-01',
				'2026-12-14'
			);

			expect(result.kind).toBe('notSupported');
		});
	});

	describe('getFxRates', () => {
		it('reads USD/CAD from FX_DAILY, with no weekend rows', async () => {
			const { av, urls } = adapterFor({ body: fxUsdcad });

			const result = await av.getFxRates('USD', 'CAD', '2026-12-04', '2026-12-08');

			expect(urls[0].searchParams.get('function')).toBe('FX_DAILY');
			expect(urls[0].searchParams.get('from_symbol')).toBe('USD');
			expect(urls[0].searchParams.get('to_symbol')).toBe('CAD');
			expect(result).toEqual({
				kind: 'ok',
				value: [
					{ date: '2026-12-04', rate: '1.4234' },
					{ date: '2026-12-07', rate: '1.4246' },
					{ date: '2026-12-08', rate: '1.4248' }
				]
			});
		});
		/** A full compact FX series: 100 weekday rows from Monday 2026-06-01, no weekends. */
		function compactFxFromMonday() {
			const series: Record<string, { '4. close': string }> = {};
			for (let day = new Date('2026-06-01T00:00:00Z'); Object.keys(series).length < 100;) {
				if (day.getUTCDay() % 6 !== 0) {
					series[day.toISOString().slice(0, 10)] = { '4. close': '1.40000' };
				}
				day = new Date(day.getTime() + 86_400_000);
			}
			return { 'Meta Data': {}, 'Time Series FX (Daily)': series };
		}

		it.each([
			['a Sunday (an EODHD weekend row)', '2026-05-31'],
			['the Friday before', '2026-05-29']
		])(
			'catches up from %s when the compact series starts the next weekday: no gap',
			async (_, from) => {
				const { av } = adapterFor({ body: compactFxFromMonday() });

				const result = await av.getFxRates('USD', 'CAD', from, '2026-06-02');

				expect(result).toEqual({
					kind: 'ok',
					value: [
						{ date: '2026-06-01', rate: '1.4' },
						{ date: '2026-06-02', rate: '1.4' }
					]
				});
			}
		);

		it('answers notSupported when a weekday falls between the catch-up start and the series', async () => {
			const { av } = adapterFor({ body: compactFxFromMonday() });

			// Friday 2026-05-29 would be missing.
			const result = await av.getFxRates('USD', 'CAD', '2026-05-28', '2026-06-02');

			expect(result.kind).toBe('notSupported');
		});
	});

	describe('search', () => {
		it('maps the recorded Toronto hit onto a TSX ETF, .TRT stripped', async () => {
			const { av, urls } = adapterFor({ body: searchXeqt });

			const result = await av.search('XEQT');

			expect(urls[0].searchParams.get('function')).toBe('SYMBOL_SEARCH');
			expect(urls[0].searchParams.get('keywords')).toBe('XEQT');
			expect(result).toEqual({
				kind: 'ok',
				value: [
					{
						ticker: 'XEQT',
						market: 'TSX',
						name: 'iShares Core Equity Portfolio',
						type: 'etf',
						currency: 'CAD',
						isin: null
					}
				]
			});
		});

		it('maps United States hits to US, restores dotted tickers, and drops other regions and Toronto listings off the TSX', async () => {
			const row = (symbol: string, region: string, type: string, currency: string) => ({
				'1. symbol': symbol,
				'2. name': `${symbol} name`,
				'3. type': type,
				'4. region': region,
				'5. marketOpen': '09:30',
				'6. marketClose': '16:00',
				'7. timezone': 'UTC-05',
				'8. currency': currency,
				'9. matchScore': '0.5'
			});
			const { av } = adapterFor({
				body: {
					bestMatches: [
						row('SHOP', 'United States', 'Equity', 'USD'),
						row('BRK-B', 'United States', 'Equity', 'USD'),
						row('RCI-B.TRT', 'Toronto', 'Equity', 'CAD'),
						row('SHOP.TRT', 'Toronto', 'Equity', 'CAD'),
						row('BBB.TRV', 'Toronto Venture', 'Equity', 'CAD'),
						row('VOD.LON', 'United Kingdom', 'Equity', 'GBX')
					]
				}
			});

			const result = await av.search('shop');

			expect(
				result.kind === 'ok' && result.value.map((hit) => [hit.ticker, hit.market, hit.type])
			).toEqual([
				['SHOP', 'US', 'stock'],
				['BRK.B', 'US', 'stock'],
				['RCI.B', 'TSX', 'stock'],
				['SHOP', 'TSX', 'stock']
			]);
		});

		it('finds a Security with the same {ticker, market} identity as EODHD does', async () => {
			const counter = { used: async () => 0, reserve: async () => true };
			const search = (adapter: ReturnType<typeof createAlphaVantageAdapter>) =>
				createMarketData({ adapter, dailyLimit: 20, counter }).search('XEQT');
			const viaAv = await search(adapterFor({ body: searchXeqt }).av);
			const { fetch } = fakeFetch({ body: eodhdSearchXeqt });
			const viaEodhd = await search(createEodhdAdapter({ apiKey: API_KEY, fetch }));

			const identity = (answer: typeof viaAv) =>
				answer.kind === 'ok' ? answer.value.map(({ ticker, market }) => ({ ticker, market })) : [];
			expect(identity(viaAv)).toEqual([{ ticker: 'XEQT', market: 'TSX' }]);
			expect(identity(viaAv)).toEqual(identity(viaEodhd));
		});
	});

	describe('getSplits', () => {
		it('reads whole split factors as n:1, oldest first, from `since`', async () => {
			const { av, urls } = adapterFor({ body: splitsAapl });

			const result = await av.getSplits({ ticker: 'AAPL', market: 'US' }, '2005-01-01');

			expect(urls[0].searchParams.get('function')).toBe('SPLITS');
			expect(urls[0].searchParams.get('symbol')).toBe('AAPL');
			expect(result).toEqual({
				kind: 'ok',
				value: [
					{ exDate: '2005-02-28', numerator: 2, denominator: 1 },
					{ exDate: '2014-06-09', numerator: 7, denominator: 1 },
					{ exDate: '2020-08-31', numerator: 4, denominator: 1 }
				]
			});
		});

		it('keeps a non-whole factor as is, so it is stored as a Pending split', async () => {
			const { av } = adapterFor({
				body: { symbol: 'XYZ', data: [{ effective_date: '2024-05-01', split_factor: '0.3333' }] }
			});

			const result = await av.getSplits({ ticker: 'XYZ', market: 'US' }, '2000-01-01');

			expect(result).toEqual({
				kind: 'ok',
				value: [{ exDate: '2024-05-01', numerator: 0.3333, denominator: 1 }]
			});
		});

		it('reports no TSX splits (SHOP.TRT has none despite its 2022 10:1)', async () => {
			const { av, urls } = adapterFor({ body: splitsShopTrt });

			const result = await av.getSplits({ ticker: 'SHOP', market: 'TSX' }, '2000-01-01');

			expect(urls[0].searchParams.get('symbol')).toBe('SHOP.TRT');
			expect(result).toEqual({ kind: 'ok', value: [] });
		});
	});

	describe('failures', () => {
		const xeqt = { ticker: 'XEQT', market: 'TSX' } as const;

		it('answers notSupported for the recorded unknown-symbol body (HTTP 200)', async () => {
			const { av } = adapterFor({ body: errUnknownSymbol });

			const result = await av.getCloses(xeqt, '2026-12-03', '2026-12-09');

			expect(result.kind).toBe('notSupported');
		});

		// Community-reported wording; not yet seen live.
		const DAILY_LIMIT =
			'Thank you for using Alpha Vantage! Our standard API rate limit is 25 requests per day.';
		const PER_SECOND =
			'Thank you for using Alpha Vantage! Please consider spreading out your free API requests ' +
			'more sparingly (1 request per second).';
		const PREMIUM =
			'Thank you for using Alpha Vantage! This is a premium endpoint. You may subscribe to any ' +
			'of the premium plans to instantly unlock all premium endpoints.';

		it.each(['Information', 'Note'])(
			'answers rateLimited for an HTTP 200 body carrying the daily limit as %s, without leaking the key',
			async (key) => {
				const { av } = adapterFor({ body: { [key]: `${DAILY_LIMIT} Key: ${API_KEY}` } });

				const results = await Promise.all([
					av.search('XEQT'),
					av.getCloses(xeqt, '2026-12-03', '2026-12-09'),
					av.getFxRates('USD', 'CAD', '2026-12-03', '2026-12-09'),
					av.getSplits(xeqt, '2000-01-01')
				]);

				expect(results.map((result) => result.kind)).toEqual(Array(4).fill('rateLimited'));
				expect(JSON.stringify(results)).not.toContain(API_KEY);
			}
		);

		it.each([
			['the per-second throttle, which passes', PER_SECOND],
			['any other notice, such as a premium endpoint', PREMIUM]
		])('answers unavailable, not rateLimited, for %s', async (_, text) => {
			const { av } = adapterFor({ body: { Information: text } });

			const result = await av.getCloses(xeqt, '2026-12-03', '2026-12-09');

			expect(result).toEqual({ kind: 'unavailable', detail: text });
		});

		it.each([
			[429, 'rateLimited'],
			[500, 'unavailable'],
			[503, 'unavailable']
		])('maps HTTP %i to %s', async (status, kind) => {
			const { av } = adapterFor({ status, body: 'Error' });

			expect((await av.getCloses(xeqt, '2026-12-03', '2026-12-09')).kind).toBe(kind);
		});

		it('answers unavailable on a network error, without leaking the key', async () => {
			const { av } = adapterFor(
				new TypeError(`fetch failed: https://www.alphavantage.co/query?apikey=${API_KEY}`)
			);

			const result = await av.getCloses(xeqt, '2026-12-03', '2026-12-09');

			expect(result.kind).toBe('unavailable');
			expect(JSON.stringify(result)).not.toContain(API_KEY);
		});

		it.each([
			['a body that is not JSON', '<html>maintenance</html>'],
			['a JSON body that is not an object', ['not', 'an', 'object']],
			['an object without the series', { 'Meta Data': {} }]
		])('answers unavailable for %s', async (_, body) => {
			const { av } = adapterFor({ body });

			expect((await av.getCloses(xeqt, '2026-12-03', '2026-12-09')).kind).toBe('unavailable');
		});
	});

	describe('pacing', () => {
		/** A clock that only moves when the adapter waits, or when the test says. */
		function pacedAdapter() {
			let clock = 0;
			const waits: number[] = [];
			const { fetch, urls } = fakeFetch({ body: dailyXeqt });
			const av = createAlphaVantageAdapter({
				apiKey: API_KEY,
				fetch,
				now: () => clock,
				wait: async (ms) => {
					waits.push(ms);
					clock += ms;
				}
			});
			return { av, urls, waits, advance: (ms: number) => (clock += ms) };
		}
		const xeqt = { ticker: 'XEQT', market: 'TSX' } as const;

		it('spaces calls at least 1.2 s apart, so the per-second throttle never answers', async () => {
			const { av, urls, waits } = pacedAdapter();

			await Promise.all([
				av.getCloses(xeqt, '2026-12-03', '2026-12-09'),
				av.getFxRates('USD', 'CAD', '2026-12-03', '2026-12-09'),
				av.search('XEQT')
			]);

			expect(urls).toHaveLength(3);
			expect(waits).toEqual([1200, 1200]);
		});

		it('doesn’t wait when the last call was long enough ago', async () => {
			const { av, waits, advance } = pacedAdapter();

			await av.getCloses(xeqt, '2026-12-03', '2026-12-09');
			advance(5000);
			await av.getCloses(xeqt, '2026-12-03', '2026-12-09');

			expect(waits).toEqual([]);
		});
	});
});
