# EODHD API capabilities for invest v1

Research for [#445](https://github.com/glennsyang/sheppakai-apps/issues/445) (part of map [#444](https://github.com/glennsyang/sheppakai-apps/issues/444)). Sources were read on 2026-11-30 from eodhd.com. Pricing and plan names change, so check them again before you subscribe.

**Use case:** one user and about 30 TSX and US securities (holdings plus watchlist). Daily closes are refreshed once a day, reporting is in CAD, dividends are entered by hand, and watchlist alerts run off the daily close.

## TL;DR

- **Plan:** Use **Historian** (EODHD's "EOD Historical Data — All World"). It costs **$19.99/mo, or $199/yr**, and gives 100,000 calls a day, 30+ years of history, EOD prices for stocks, ETFs and FX, dividends and splits, search, and bulk. The free plan (20 calls a day, 1 year of history) is enough for development but not for a daily refresh of 30 symbols. [pricing]
- **Daily cost:** About 30 per-symbol EOD calls plus 1 FX call comes to roughly **31 calls a day**, at 1 call each. A bulk request for a whole exchange costs 100 calls, so **don't use bulk** at this scale. [limits]
- **Tickers:** `{CODE}.{EXCHANGE}`. TSX is `.TO` (for example `SHOP.TO`, `XIU.TO`) and Cboe Canada (formerly NEO) is `.NEO`. Any NYSE, NASDAQ or US ETF symbol is `.US` (for example `AAPL.US`, `VTI.US`). FX is `USDCAD.FOREX`. [eod] [llms] [exchanges]
- **Currency:** Each security's currency comes back as the `Currency` field from search and the exchange symbol list. The EOD price rows themselves carry no currency, so store it per security when the security is added. [search] [exchanges]
- **Licence:** A personal plan covers one person who views the data only themselves. A single-user, self-hosted app fits that, though the terms say "own devices" and don't mention servers. Sharing the app or its data with family or anyone else is not allowed. [personal-use]

## Plans

| Plan                                       | Price                    | Calls/day                       | Req/min | History | Relevant inclusions                                                                            |
| ------------------------------------------ | ------------------------ | ------------------------------- | ------- | ------- | ---------------------------------------------------------------------------------------------- |
| Free ("Sandbox")                           | $0                       | 20 (+500 one-off welcome bonus) | 20      | 1 yr    | EOD prices, dividends and splits, forex EOD, search. **No bulk**                               |
| **Historian** (EOD Historical — All World) | **$19.99/mo or $199/yr** | 100,000                         | 1,000   | 30+ yrs | EOD for stocks, ETFs, FX, crypto and indices, dividends and splits, search, bulk, delayed live |
| Active trader (EOD+Intraday Extended)      | $29.99/mo or $299.90/yr  | 100,000                         | 1,000   | 30+ yrs | Historian plus intraday, technicals, screener                                                  |
| Equity analyst (Fundamentals)              | $59.99/mo                | 100,000                         | 1,000   | 30+ yrs | Fundamentals. **Excludes dividends and splits** and live data                                  |
| All-In-One                                 | $99.99/mo or $999.90/yr  | 100,000                         | 1,000   | 30+ yrs | Everything                                                                                     |

- Billing is monthly with a one-month minimum and no long-term commitment. Annual billing saves about two months. [pricing] [plans]
- The pricing page now uses the marketing name "Historian", while the docs and help pages still say "EOD Historical Data — All World". Both describe the same $19.99 EOD plan. The name mapping is inferred from the price and feature set, because no page states it outright. [pricing] [plans]
- A `demo` token works only for a fixed set of tickers (AAPL.US, TSLA.US, VTI.US, AMZN.US, BTC-USD.CC, EURUSD.FOREX). It returns 403 for anything else, including `XIU.TO`, which I checked directly. Search needs a real (free) token. [eod] [search]

### Licence (personal plans)

- These are "Personal Plans (Personal use)". Commercial and B2B use is priced separately. [pricing]
- **Personal use** means one person using the data for their own investing. The help page says "Private display to yourself on your own devices is personal use." [personal-use]
- **Not allowed:** showing the data to anyone else, including "family members, friends or groups", or in "an app used by others". Sharing it in another format (spreadsheets, charts, screenshots) is also prohibited. [personal-use]
- **Implication:** invest v1 must stay single-user. The repo's other apps let `ALLOWED_EMAILS` hold several users, so invest needs one allowed email only, or at least must never show price data to a second user. Self-hosting on a server isn't addressed explicitly; the page suggests emailing sales if in doubt. [personal-use]
- Redistribution stays banned after the subscription ends. [terms] [help-search]

## Endpoints

All endpoints take `api_token` and `fmt=json`. **The default format is CSV, and a misspelled or wrongly-cased `fmt` silently falls back to CSV**, so always send exactly `fmt=json`. [eod] [div-splits]

### EOD prices, per symbol (use this)

`GET https://eodhd.com/api/eod/{CODE}.{EXCH}?api_token=…&fmt=json&from=YYYY-MM-DD&to=YYYY-MM-DD`

- **Fields:** `date`, `open`, `high`, `low`, `close` (raw, unadjusted), `adjusted_close` (adjusted for splits **and** dividends), and `volume` (split-adjusted). [eod]
- **Other parameters:** `period=d|w|m`, `order=a|d`, and `filter=last_close` to return a single value. Unknown values for `period` and `order` are ignored silently. [eod]
- **Cost:** 1 call per request whatever the date range, so a full 30-year backfill is still 1 call. A 404 also costs 1 call. [eod] [limits]
- **For the daily refresh,** request `from=<last stored date + 1>`, or a short window to catch revisions. Value holdings off `close` (the price actually traded) and use `adjusted_close` only for return charts.

### EOD prices, bulk per exchange (don't use for v1)

`GET https://eodhd.com/api/eod-bulk-last-day/{EXCH}?api_token=…&fmt=json[&date=…][&symbols=A.US,B.TO]`

- Returns the last trading day for a whole exchange. `type=splits|dividends` gives that day's corporate actions instead. [bulk]
- **Cost:** a flat 100 calls for a whole exchange, or 100 + N with `symbols`. The docs themselves recommend `symbols` for convenience, not for saving calls. With about 30 symbols across 2 exchanges, per-symbol requests (about 30 calls) cost much less than bulk (200+). [bulk] [limits]
- A `date` that falls on a non-trading day returns the previous trading day, so check the `date` in each row. [bulk]
- **Not on the free plan.** [bulk] [plans]

### FX (CAD/USD)

`GET https://eodhd.com/api/eod/USDCAD.FOREX?api_token=…&fmt=json&from=…`

- Pairs use the `{BASE}{QUOTE}.FOREX` format with no separator. `USDCAD.FOREX` means CAD per 1 USD, so multiply a USD amount by its `close` to get CAD. [llms] [forex-list]
- This is the same EOD endpoint and also costs 1 call. Forex EOD is on every plan, including Free. [pricing] [eod]
- **Caveat:** EODHD sources FX from market makers and OTC venues and aggregates it by VWAP. Its prices are "indicative" and "not appropriate for trading". The docs don't say what time of day the FX daily close is taken. That is fine for converting a portfolio into CAD for reporting, but it won't match a broker's or the Bank of Canada's rate. [forex-list] [pricing]
- `USDCAD.FOREX` has its own page on the site, so the pair exists. Only `EURUSD.FOREX` is on the demo list. [usdcad]

### Symbol search

`GET https://eodhd.com/api/search/{query}?api_token=…&fmt=json&limit=15&type=stock|etf|fund|index|all&exchange=US|TO`

- The query can be a ticker, a company name or an ISIN, URL-encoded. `limit` defaults to 15 and accepts 1–500. [search]
- **Response fields:** `Code`, `Exchange`, `Name`, `Type`, `Country`, `Currency`, `ISIN`, `isPrimary`, `previousClose`, `previousCloseDate`. [search]
- **Cost:** 1 call. Search is on the free plan but doesn't accept the demo token, and it covers **active tickers only**. [search]
- **Use it for "add security":** the user picks a result and the app stores `Code`, `Exchange`, `Name`, `Type`, `Currency` and `ISIN`. `previousClose` can seed the first price.

### Exchange and ticker lists

- `GET /api/exchanges-list/` returns each exchange's `Code`, `Currency` and other details. `GET /api/exchange-symbol-list/{EXCH}?fmt=json` returns every ticker on an exchange, each with its `Currency` and its real venue (NYSE, NASDAQ and so on) in `Exchange`. Each request costs 1 call. [exchanges]

### Dividends and splits

- `GET https://eodhd.com/api/div/{CODE}.{EXCH}?api_token=…&fmt=json&from=…&to=…`
- `GET https://eodhd.com/api/splits/{CODE}.{EXCH}?api_token=…&fmt=json&from=…&to=…`
- **Dividend fields:** `date` (the ex-date), `declarationDate`, `recordDate`, `paymentDate` (any of which may be null), `period`, `value` (split-adjusted), `unadjustedValue` (the amount actually paid) and `currency`. The **dividend currency can differ from the quote currency.** [div-splits]
- **Split fields:** `date` and `split`, a string in `"new/old"` form such as `"4.000000/1.000000"`. [div-splits]
- **Cost:** 1 call. Available on Free (1 year of history only), Historian and All-In-One. **Not on the Equity analyst (Fundamentals) plan.** [div-splits] [pricing]
- **For v1:** dividends are entered by hand, but this endpoint could later suggest or pre-fill them. The split feed matters more, because a split changes share counts and the unadjusted `close`. Either poll splits for held symbols (about 30 calls a day, or weekly), or rely on manual adjustment.

## Ticker and exchange format

| Market                                    | Suffix            | Examples                                 | Currency |
| ----------------------------------------- | ----------------- | ---------------------------------------- | -------- |
| TSX stocks and ETFs                       | `.TO` (MIC XTSE)  | `SHOP.TO`, `XIU.TO` (iShares S&P/TSX 60) | CAD      |
| Cboe Canada (formerly NEO)                | `.NEO` (MIC NEOE) | `CCDN.NEO` (ETF)                         | CAD      |
| NYSE, NASDAQ, NYSE Arca (stocks and ETFs) | `.US` (composite) | `AAPL.US`, `VTI.US`                      | USD      |
| FX                                        | `.FOREX`          | `USDCAD.FOREX`                           | n/a      |

- `.US` is one composite code for all US venues. The specific venue appears in the `Exchange` field of the symbol list, and a venue code such as `NYSE` can also be passed. The `.US` suffix can be left off on the EOD endpoint, but **always store it** so tickers are unambiguous. [exchanges] [eod]
- **Interlisted names** (for example SHOP on both TSX and NASDAQ) are separate securities with separate currencies, `SHOP.TO` in CAD and `SHOP.US` in USD. Key securities by `{code}.{exchange}`, not by bare code.
- **Currency per security:** the exchange gives a default currency (`TO`→CAD, `US`→USD), and each ticker also carries its own `Currency`. Some TSX listings trade in USD (for example `.U` units; this is general market knowledge and not confirmed in EODHD's docs), so take the ticker-level value from search instead of assuming one from the exchange. [exchanges] [search]
- The docs show no TSX Venture code. If it's ever needed, look it up in `exchanges-list` with a real token. [exchanges]

## Rate limits and errors

- **Three independent limits:** 1,000 HTTP requests a minute; the daily call allowance (20 on Free, 100,000 on paid plans), which resets at **midnight GMT**; and a separate quota for Marketplace products. [limits]
- **Call costs:** EOD, dividends, splits, search and lists cost 1 call each. Intraday and news cost 5, fundamentals 10, and bulk 100 (+N). Failed lookups (404) are still charged. A request that would go over the remaining allowance is refused entirely and charged nothing. [limits]
- **Usage endpoint:** `GET /api/user` costs 0 calls and returns `apiRequests`, `apiRequestsDate`, `dailyRateLimit` and `extraLimit`. Good for a health check. [limits]

| Status | Meaning                                                     | Handling                                    |
| ------ | ----------------------------------------------------------- | ------------------------------------------- |
| 401    | Token missing or invalid                                    | Config error. Alert and don't retry         |
| 402    | Daily calls used up (body: "API Rate Limit Exceeded…")      | Stop until after midnight GMT               |
| 403    | Valid token, but the plan doesn't cover this ticker or feed | Mark the symbol as unsupported. Don't retry |
| 404    | Symbol not found (still billed)                             | Flag the security as bad or delisted        |
| 422    | Missing or invalid parameter                                | Bug                                         |
| 429    | Per-minute limit hit                                        | Wait for `Retry-After` seconds, then retry  |

Sources: [limits] [llms] [div-splits]

**Silent failures to guard against:** a wrong `fmt` returns CSV, an unparseable date returns `200 []`, and a bulk `date` on a non-trading day returns the previous day's rows. The adapter should validate its own parameters and check the shape of each response. [eod] [div-splits] [bulk]

## Fit and recommendation

- **Daily refresh on Historian:** about 30 × `/eod` + 1 × `USDCAD.FOREX` ≈ **31 calls**, which is 0.03% of the 100,000 allowance. Even a full 30-year backfill of every symbol costs only about 31 calls. Re-checking splits daily would add about 30 more. Headroom is effectively unlimited.
- **The free plan doesn't fit.** Its 20 calls a day can't refresh 30 symbols plus FX, and it has only 1 year of history. It is still useful for building and testing the adapter against a few symbols. The one-off 500-call welcome bonus covers early development.
- **Don't use the Equity analyst plan**, because it excludes dividends and splits.
- **Seam:** keep the adapter interface provider-neutral, for example `getDailyBars(symbol, from, to)`, `getFxRate(base, quote, from, to)`, `searchSecurities(q)`, `getSplits(symbol, from)` and `getDividends(symbol, from)`. Keep EODHD's `CODE.EXCH` format, CSV default, call accounting and status codes inside the adapter. Store our own `exchange` and `currency` columns on the security instead of relying on EODHD's suffixes elsewhere in the app.
- **Schedule:** run the cron after the US close, plus a margin (for example 22:00 ET), so both TSX and US closes are published. Note that the call allowance resets at midnight GMT, not midnight Eastern.

## Open questions

- Is a self-hosted personal server covered by "your own devices"? This is probably fine, but the terms don't say. Email sales@ if certainty matters. [personal-use]
- When exactly is the FX daily close taken? Not documented.
- When is TSX EOD data published after the close? Not documented. Measure it in practice.

## Sources

- [pricing] https://eodhd.com/pricing
- [plans] https://eodhd.com/help/plans
- [personal-use] https://eodhd.com/help/personal-use
- [terms] https://eodhd.com/financial-apis/terms-conditions
- [help-search] https://eodhd.com/help/commercial
- [eod] https://eodhd.com/financial-apis/api-for-historical-data-and-volumes
- [bulk] https://eodhd.com/financial-apis/bulk-api-eod-splits-dividends
- [div-splits] https://eodhd.com/financial-apis/api-splits-dividends
- [search] https://eodhd.com/financial-apis/search-api-for-stocks-etfs-mutual-funds
- [exchanges] https://eodhd.com/financial-apis/exchanges-api-list-of-tickers-and-trading-hours (and https://eodhd.com/exchange/TO, https://eodhd.com/exchange/NEO, https://eodhd.com/financial-summary/XIU.TO)
- [forex-list] https://eodhd.com/financial-apis/list-supported-forex-currencies
- [usdcad] https://eodhd.com/financial-summary/USDCAD.FOREX
- [limits] https://eodhd.com/financial-apis/api-limits
- [llms] https://eodhd.com/llms.txt
