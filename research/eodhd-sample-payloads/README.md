# EODHD sample payloads (invest v1)

Real responses captured 2026-11-30 on the **free** plan (20 calls/day) for the
wayfinder ticket "Get an EODHD API key and make a TSX and a NYSE call" (#447).
API key redacted. Throwaway branch: never merged.

| File | Call |
| --- | --- |
| `eod_xeqt.json` | `GET /api/eod/XEQT.TO?from=2026-11-16&to=2026-11-28&fmt=json` |
| `eod_vti.json` | `GET /api/eod/VTI.US?...` (same window) |
| `eod_usdcad.json` | `GET /api/eod/USDCAD.FOREX?...` (same window) |
| `div_xeqt.json`, `div_vti.json` | `GET /api/div/<ticker>?from=2025-01-01` |
| `splits_aapl.json` | `GET /api/splits/AAPL.US?from=2000-01-01` |
| `search_xeqt.json` | `GET /api/search/XEQT` |

## Facts the provider seam must handle

1. **EOD row**: `{date, open, high, low, close, adjusted_close, volume}`; numbers, ISO date. No currency field: currency comes from search.
2. **Calendars differ per series**: VTI.US has no row for 2026-11-26 (US Thanksgiving); XEQT.TO does. USDCAD.FOREX has a Sunday row (2026-11-22, volume 0, flat OHLC). The price table must key on (security, date) and tolerate gaps and non-trading-day FX rows.
3. **Dividends**: `date` = ex-date; also `declarationDate`, `recordDate`, `paymentDate`, `period`, `value`, `unadjustedValue`, `currency` (CAD / USD). Free tier returned them.
4. **Splits**: `{date, split: "2.000000/1.000000"}`: ratio is a **string** `num/den` to parse.
5. **Search**: `{Code, Exchange: "TO", Name, Type, Country, Currency, ISIN, isPrimary, previousClose, previousCloseDate}`. Gives ISIN and currency; no MIC, so the adapter maps `TO`→XTSE, `US`→ exchange unknown (EODHD lumps NYSE/NASDAQ/Arca under `US`).
6. `adjusted_close == close` over a short window with no corporate action, as expected.
