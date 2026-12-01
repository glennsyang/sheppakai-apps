# How other market data providers shape the same data

Research for [#446](https://github.com/glennsyang/sheppakai-apps/issues/446) (map: [#444](https://github.com/glennsyang/sheppakai-apps/issues/444)). Researched 2026-11-30.

**Question:** EODHD is the first provider for `apps/invest` (one user, TSX and US holdings, CAD reporting, daily closes only). How do the likely replacements express end-of-day prices, FX rates, symbol identity, dividends and splits, and what do their free or cheap tiers allow? What do they all share, and where do they differ in ways the provider seam has to absorb?

**Providers compared:** Twelve Data, Tiingo and Alpha Vantage, with EODHD as the baseline. Financial Modeling Prep was on the list, but its docs site (`site.financialmodelingprep.com`) returned HTTP 403 to every automated fetch, so none of its claims could be checked against a primary source. It is left out.

Sources are the official docs, plus first-party API responses where the docs left a field shape unclear. Those responses came from Alpha Vantage's `demo` key on the documented example URLs and from Tiingo's published `supported_tickers.zip`.

---

## TL;DR

1. **Tiingo can't replace EODHD for this app.** It has no TSX coverage. Its daily `supported_tickers.csv` lists no Canadian exchange and no CAD-priced instrument. `RY` and `TD` appear only as NYSE listings priced in USD, and `SHOP` only as a NASDAQ listing.
2. **What all of them share for EOD:** a calendar date (`YYYY-MM-DD`, or a datetime at midnight) plus `open/high/low/close/volume`, where `close` is the raw, as-traded price. Adjusted values are always a separate, provider-computed field or mode. The seam should store the **raw close** and the **corporate actions** and work out any adjustment itself.
3. **Symbol identity differs on every provider.** EODHD uses `SHOP.TO`, Alpha Vantage `SHOP.TRT`, and Twelve Data `symbol=SHOP` with `exchange=TSX` or `mic_code=XTSE` as separate parameters. Tiingo uses a bare ticker and isn't exchange-qualified at all. The seam needs a canonical identity of **(ticker, ISO 10383 MIC)** and a mapping to each provider's symbol.
4. **Dividends and splits come in different shapes.** The differences are: separate endpoints versus fields inside the price series; split ratio given as a string, a float or a numerator/denominator pair, with direction varying; dividend amounts that may or may not be split-adjusted; payment and record dates only sometimes present. The seam should normalise to `{exDate, amount (unadjusted), currency?, payDate?}` and `{exDate, numerator, denominator}`.
5. **FX:** every provider returns daily USD↔CAD OHLC. Pair syntax differs (`USDCAD.FOREX`, `USD/CAD`, `from_symbol`/`to_symbol`, `usdcad`), and so does the time zone or cut-off used for the daily bar. The seam needs `getFxDaily(base, quote, from, to)` returning `{date, close}`.
6. **Free tiers are tight.** On free plans, TSX plus dividends and splits are fully reachable only on EODHD (20 calls/day, 1 year of history) and Alpha Vantage (25 requests/day). Alpha Vantage's adjusted series and `outputsize=full` are premium-only, but its separate `DIVIDENDS` and `SPLITS` endpoints are free-tier. Twelve Data's dividends and splits need the $29/month Grow plan, and its TSX access is unclear (see below).

---

## 1. End-of-day prices

| Provider | Endpoint | Raw close | Adjusted | Date |
| --- | --- | --- | --- | --- |
| EODHD | `/api/eod/{SYMBOL}` | `close`: "as traded — not adjusted" | `adjusted_close` (splits **and** dividends; recalculated as new dividends arrive). `volume` is split-adjusted | `date`, `YYYY-MM-DD` |
| Twelve Data | `/time_series?interval=1day` | `values[].close` (affected by `adjust`) | `adjust` param: `all` \| `splits` \| `dividends` \| `none`, **default `splits`** | `values[].datetime` (`2006-01-02` form); `timezone` defaults to the exchange's |
| Tiingo | `/tiingo/daily/<ticker>/prices` | `close` | `adjOpen/adjHigh/adjLow/adjClose/adjVolume` ("incorporates both split and dividend adjustments") | `date` |
| Alpha Vantage | `TIME_SERIES_DAILY` (free, last 100 days only) / `TIME_SERIES_DAILY_ADJUSTED` (premium) | `"4. close"` | `"5. adjusted close"` (premium only) | Object keyed by date (`"2026-11-30": {...}`). Meta gives `"5. Time Zone": "US/Eastern"` |

Notes:

- Alpha Vantage's response isn't an array. It's an object keyed by date string, with numbered string keys (`"1. open"`) and all values as **strings**. Its free `outputsize=compact` returns only the latest 100 data points, and `full` needs premium.
- Twelve Data **adjusts for splits by default**. An adapter that wants raw closes has to send `adjust=none` explicitly.
- EODHD's `adjusted_close` for a past date changes whenever a new dividend arrives. Storing it makes stored history unstable, which is another reason to store raw data.

Sources: [EODHD EOD API](https://eodhd.com/financial-apis/api-for-historical-data-and-volumes), [Twelve Data time series](https://twelvedata.com/docs/market-data/time-series), [Tiingo EOD](https://www.tiingo.com/documentation/end-of-day), [Alpha Vantage docs](https://www.alphavantage.co/documentation/), plus live `demo`-key responses for `TIME_SERIES_DAILY` and `TIME_SERIES_DAILY_ADJUSTED` (IBM).

## 2. FX rates (USD↔CAD daily)

| Provider | How | Pair syntax | Fields |
| --- | --- | --- | --- |
| EODHD | Same `/api/eod/` endpoint | `EURUSD.FOREX` (so `USDCAD.FOREX`) | Same as equities |
| Twelve Data | `/time_series` (forex symbols accepted) or `/exchange_rate?date=` for a single point | `EUR/USD` (slash) | `/exchange_rate`: `symbol`, `rate`, `timestamp` (Unix) |
| Tiingo | `/tiingo/fx/<ticker>/prices?resampleFreq=1day` (REST marked beta) | `<ticker>` (base+quote pair; docs give no example) | `date`, `ticker`, `open/high/low/close` |
| Alpha Vantage | `FX_DAILY` | `from_symbol=USD&to_symbol=CAD` | Keyed by date, `"4. close"`. Meta `"6. Time Zone": "UTC"` |

**Seam impact:** FX is a time series of `{date, close}` for an ordered (base, quote) pair everywhere, but the request shape differs. Where providers say when the daily bar closes, they disagree: Alpha Vantage FX uses UTC dates, while its equities use US/Eastern. Tiingo describes FX market hours in EST without saying where the daily cut falls. The seam should treat "the FX rate for date D" as the provider's daily close for D, not try to line up close times.

Sources: [Twelve Data exchange rate](https://twelvedata.com/docs/currencies/exchange-rate), [Tiingo FX](https://www.tiingo.com/documentation/forex), [Alpha Vantage docs](https://www.alphavantage.co/documentation/) plus live `FX_DAILY` `demo` response, [EODHD EOD API](https://eodhd.com/financial-apis/api-for-historical-data-and-volumes).

## 3. Symbol identity and TSX coverage

| Provider | Identity form | TSX example | TSX coverage |
| --- | --- | --- | --- |
| EODHD | `TICKER.EXCHANGE` single string | `SHOP.TO` | Yes. Exchange code `TO` is named on the [exchanges page](https://eodhd.com/financial-apis/exchanges-api-list-of-tickers-and-trading-hours). The `demo` key couldn't confirm a live `.TO` call |
| Twelve Data | `symbol` plus optional `exchange` / `mic_code` (ISO 10383) / `country` params. Also accepts `isin`, `cusip`, `figi` (figi needs the Ultra plan) | `symbol=SHOP&mic_code=XTSE` | **Unclear on cheap plans.** Pricing names no Canadian exchange for Basic or Grow. Canadian equities are documented as a Cboe Canada **add-on** (non-professional from $180/year) |
| Tiingo | Bare `ticker`. Meta gives `exchangeCode` | none | **No.** `supported_tickers.csv` (2026-11-30) has no Canadian exchange and only USD/CNY/HKD/AUD `priceCurrency` |
| Alpha Vantage | `TICKER.SUFFIX` single string | `SHOP.TRT` (TSX), `GPV.TRV` (TSX-V) | Yes (documented example on `TIME_SERIES_DAILY`) |

Notes:

- Twelve Data's `symbol_search` returns `symbol, instrument_name, exchange, mic_code, exchange_timezone, instrument_type, country, currency` per match. Alpha Vantage's `SYMBOL_SEARCH` returns `"1. symbol"…"9. matchScore"`, including `"4. region"` and `"8. currency"`.
- **Currency subunits:** Alpha Vantage reported `"8. currency": "GBX"` (pence) for `TSCO.LON`. That doesn't affect CAD or USD, but it shows the listing currency should come from the provider and not be assumed.
- The same company trades as different instruments: `RY` on NYSE (USD) and on TSX (CAD). Identity has to include the venue, not just the ticker.

**Seam impact:** use a canonical `{ticker, mic}` (`XTSE`, `XNYS`, `XNAS`, and so on) and give each adapter a function from it to the provider's symbol (`SHOP.TO`, `SHOP.TRT`, `symbol=SHOP&mic_code=XTSE`). MIC is the only exchange identifier that a provider here takes natively (Twelve Data). The others use their own suffixes, so the mapping table belongs in the adapter.

Sources: [Twelve Data symbol search](https://twelvedata.com/docs/discovery/symbol-search), [Twelve Data time series](https://twelvedata.com/docs/market-data/time-series), [Twelve Data pricing](https://twelvedata.com/pricing), [Twelve Data: Canadian equities market data](https://support.twelvedata.com/en/articles/15303158-canadian-equities-market-data), [Tiingo EOD](https://www.tiingo.com/documentation/end-of-day) and its [supported_tickers.zip](https://apimedia.tiingo.com/docs/tiingo/daily/supported_tickers.zip), [Alpha Vantage docs](https://www.alphavantage.co/documentation/).

## 4. Dividends and splits

| Provider | Dividends | Splits |
| --- | --- | --- |
| EODHD | `/api/div/{SYMBOL}`: `date` (ex), `declarationDate`, `recordDate`, `paymentDate`, `period`, `value` (**split-adjusted**), `unadjustedValue` (as paid), `currency`. JSON only via `fmt=json` (CSV default returns just date+amount) | `/api/splits/{SYMBOL}`: `date`, `split` as a **string** `"2.000000/1.000000"` (new/old) |
| Twelve Data | `/dividends`: `ex_date`, `amount`. `adjust` param **default `true`**. 20 credits/symbol, Grow plan+ | `/splits`: `date`, `description`, `ratio` (4-for-1 → `0.25`), `from_factor`, `to_factor`. 20 credits/symbol, Grow plan+ |
| Tiingo | **No separate endpoint.** `divCash` per price row (non-zero on ex-date) | `splitFactor` per price row ("splits, reverse splits, or … a distribution") |
| Alpha Vantage | `DIVIDENDS` (free): `ex_dividend_date`, `declaration_date`, `record_date`, `payment_date`, `amount` (string). Also `"7. dividend amount"` per row in the premium adjusted series | `SPLITS` (free): `effective_date`, `split_factor` (string, e.g. `"2.0000"`). Also `"8. split coefficient"` per row (premium) |

Points the seam must absorb:

- **Where the events come from:** a separate endpoint (EODHD, Twelve Data, Alpha Vantage) or fields inside the price rows (Tiingo, and Alpha Vantage adjusted). An adapter on the second kind has to pull the events out of the price series.
- **Split ratio encoding:** `"2.000000/1.000000"` (EODHD), `ratio 0.25` plus `from_factor`/`to_factor` (Twelve Data; the ratio is the **inverse** of the shares multiplier), `"2.0000"` (Alpha Vantage). Normalise to `{numerator, denominator}` = new shares : old shares.
- **Non-split "splits":** Alpha Vantage reports IBM `2021-11-04` with `split_factor "1.0460"`, which is the Kyndryl spin-off. Tiingo's `splitFactor` also covers "distributions". Code consuming the seam shouldn't assume every split event is a whole-number share split, and shouldn't use these events to change the share counts the user recorded without checking.
- **Dividend amount basis:** EODHD gives both adjusted and unadjusted. Twelve Data defaults to adjusted (`adjust=true`). Alpha Vantage and Tiingo don't say. The seam should ask for and store the **as-paid** amount per share on the ex-date, and the adapter should turn adjustment off wherever a switch exists.
- **Dates:** the ex-date is the only date every provider gives. Pay and record dates are optional (EODHD, Alpha Vantage only). Only EODHD returns dividend `currency`. Others must fall back to the listing's currency.

Sources: [EODHD splits & dividends](https://eodhd.com/financial-apis/api-splits-dividends), [Twelve Data dividends](https://twelvedata.com/docs/fundamentals/dividends), [Twelve Data splits](https://twelvedata.com/docs/fundamentals/splits), [Tiingo EOD](https://www.tiingo.com/documentation/end-of-day), [Alpha Vantage docs](https://www.alphavantage.co/documentation/) plus live `DIVIDENDS`/`SPLITS` `demo` responses.

## 5. Free and cheap tiers

| Provider | Free | Cheapest paid | Relevant gotchas |
| --- | --- | --- | --- |
| EODHD | 20 calls/day, past 1 year of history, personal use. 404s still count | (out of scope here) | |
| Twelve Data | Basic: 8 credits/min, 800/day. US equities, forex, crypto. **No dividends/splits.** "Not licensed for commercial use" | Grow $29/month ($24 annual): 55 credits/min, no daily cap, dividends+splits | Credits per call: time_series 1/symbol, dividends/splits **20**/symbol. Canada via paid Cboe Canada add-on |
| Tiingo | Starter: 50 req/hour, 1,000/day, 500 unique symbols/month, "Internal Use Only" | Power $30/month: 10,000/hour, 100,000/day | No TSX, so moot |
| Alpha Vantage | 25 requests/day ("standard API usage limit") | Premium (per-minute tiers) | Free gets `TIME_SERIES_DAILY` compact (100 days), `FX_DAILY`, `DIVIDENDS`, `SPLITS`. Premium needed for `TIME_SERIES_DAILY_ADJUSTED` and `outputsize=full` |

Sources: [EODHD EOD API](https://eodhd.com/financial-apis/api-for-historical-data-and-volumes), [Twelve Data pricing](https://twelvedata.com/pricing), [Tiingo pricing](https://www.tiingo.com/about/pricing), [Alpha Vantage premium](https://www.alphavantage.co/premium/), [Alpha Vantage docs](https://www.alphavantage.co/documentation/).

**Budget impact:** a portfolio of N holdings plus one FX pair needs about N+1 price calls per daily sync, plus occasional corporate-action calls. With 20–25 calls/day on EODHD or Alpha Vantage free, the seam should support **incremental fetches** (from the last stored date), and if possible bulk or batch calls, rather than refetching full history.

---

## Common denominator (what the seam can promise)

```
getDailyCloses(instrument, from, to)  -> { date: 'YYYY-MM-DD', close: number /* raw, as traded */ }[]
getFxDaily(base, quote, from, to)     -> { date, close }[]
getDividends(instrument, from, to)    -> { exDate, amount /* as paid, per share */, currency?, payDate? }[]
getSplits(instrument, from, to)       -> { exDate, numerator, denominator }[]
instrument = { ticker, mic }           // adapter maps to provider symbol
```

Every provider here (that covers TSX) can fill each of these, with some adapter work.

## Differences the adapter must absorb

1. **Symbol mapping** from `{ticker, mic}` to the provider's symbol (suffix string versus separate params).
2. **Raw versus adjusted defaults:** send `adjust=none` on Twelve Data, read `close` and not `adjusted_close`, and keep adjusted values out of storage.
3. **Response shape:** arrays versus date-keyed objects. Numbers versus numeric strings (Alpha Vantage). Date versus datetime.
4. **Where corporate actions come from:** separate endpoints versus fields embedded in price rows.
5. **Split ratio encoding and direction**, and "splits" that are really spin-off distributions.
6. **Dividend amount basis** (split-adjusted versus as-paid) and missing currency or pay dates.
7. **FX pair syntax** and day-boundary conventions.
8. **Quota model:** calls/day versus credits/minute versus requests/hour plus unique symbols/month, and per-endpoint credit weights. The seam should expose some "cost" or budget hook, or at least let a sync stop partway and pick up again.
9. **Coverage is a property of the provider:** Tiingo has no TSX, and Twelve Data needs an add-on. A provider must be able to say "instrument not supported" separately from "no data".

## Open questions

- Twelve Data: does `/time_series` with `mic_code=XTSE` work on Basic or Grow for EOD without the Cboe Canada add-on? The official pages don't say. Testing with a free key would settle it.
- Financial Modeling Prep wasn't evaluated, because its docs block automated fetching. Someone would need to read it by hand in a browser.
