# External API (`/api/v1`)

A read-only JSON API for using Invest from outside the web UI, such as a personal assistant or a
script. Authentication, the response envelope, error codes, CORS and what's out of scope are shared
with the other apps and documented in [docs/API_CONVENTIONS.md](../../../docs/API_CONVENTIONS.md).
This file covers what's specific to Invest. Terms are the ones in [GLOSSARY.md](../GLOSSARY.md).

## Keys

- Created and revoked by an admin from **Admin → API keys** (`/admin/api-keys`).
- **Admin → API logs** (`/admin/api-logs`) shows the audit trail of writes. There are no write
  routes yet, so it is empty.
- A key's scopes can't be changed. To add one, create a new key and revoke the old one.
- Each key may make 100 requests a minute.
- Banning or demoting an admin disables every key they own.

**Licence:** closes and FX rates come from EODHD, whose personal licence allows one viewer. Give
keys only to your own tools, and don't republish what they read.

## Data visibility

A key acts as the user who owns it:

- Accounts, Transactions, Watchlist entries and Alerts are that user's only. Another user's id
  answers `404`, the same as one that doesn't exist.
- Securities, their closes and Splits, and FX rates are shared by every user.

## Scopes

| Scope               | Grants                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts:read`     | `GET /accounts`, `GET /accounts/{id}`                                                                                                           |
| `transactions:read` | `GET /transactions`, `GET /transactions/{id}`                                                                                                   |
| `securities:read`   | `GET /securities`, `GET /securities/{id}`, `GET /securities/{id}/closes`, `GET /securities/{id}/splits`, `GET /splits/pending`, `GET /fx-rates` |
| `portfolio:read`    | `GET /holdings`, `GET /portfolio`, `GET /portfolio/value-history`, `GET /dividends`, `GET /could-buy`                                           |
| `watchlist:read`    | `GET /watchlist`                                                                                                                                |
| `alerts:read`       | `GET /alerts`                                                                                                                                   |

## Values

- Money, quantities and rates are decimal strings (`"138.5"`), never JSON numbers.
- Percentages are fractions: `"0.05"` is 5%.
- Dates are `YYYY-MM-DD`.
- `null` means not known, never zero: a Security awaiting its first close, or an Account with no
  cash start.
- `…Native` is in the Security's own currency and `…Cad` is in CAD.
- No route calls a market data provider. Prices are the stored closes from the last Daily update.

## Endpoints

```bash
curl -H "Authorization: Bearer <key>" "https://invest.example.com/api/v1/portfolio"
```

### Accounts

`GET /api/v1/accounts` — every Account by name: `id`, `name`, `type`, `baseCurrency`, `cashStart`
(`{ date, amount }` or `null`) and `cash` in the base currency.

`GET /api/v1/accounts/{id}` — one Account.

### Transactions

`GET /api/v1/transactions` — newest first. Query parameters, all optional:

| Parameter               | Meaning                                                                 |
| ----------------------- | ----------------------------------------------------------------------- |
| `accountId`             | Only this Account                                                       |
| `securityId`            | Only this Security                                                      |
| `type`                  | `buy`, `sell`, `dividend`, `deposit`, `withdrawal` or `cash_correction` |
| `startDate` / `endDate` | Inclusive, given together. Use them to reach past `limit`               |
| `limit`                 | 1–200, default 50                                                       |

Each has its Account and Security names, its own `fxRate`, and `realizedNative` / `realizedCad` on a
sell. A Cash transaction has no Security, so `securityId`, `ticker`, `market` and `currency` are
`null`. A Cash correction's `amount` is the difference it recorded; `cashTo` is the Cash it set.

`GET /api/v1/transactions/{id}` — one Transaction.

### Securities and market data

`GET /api/v1/securities` — every Security by ticker: `id`, `ticker`, `market`, `name`, `type`,
`currency`, `isin`.

`GET /api/v1/securities/{id}` — one, with `latestClose` (`date`, `close`, `change`, `changePct`, in
today's share terms) or `null` while awaiting a price.

`GET /api/v1/securities/{id}/closes` — daily closes, oldest first: `close` as traded and
`adjustedClose` in today's share terms, so a Split is no cliff.

`GET /api/v1/securities/{id}/splits` — its applied and pending Splits, newest first.

`GET /api/v1/splits/pending` — every Pending split, with its Security.

`GET /api/v1/fx-rates` — USD/CAD by date (`{ date, rate }`), oldest first. For a date with no rate,
use the latest one before it.

### Holdings and portfolio

`GET /api/v1/holdings` — one row per Security held in each Account: `quantity`, `averageCost…`,
`cost…`, `latestClose`, `value…`, `dailyChange…`, `realized…` and `totalReturn…`.

`GET /api/v1/portfolio` — everything rolled up in CAD:

```jsonc
{
	"valueCad": "795",
	"dailyChangeCad": "15",
	"dailyChangePct": "0.0192…",
	"investedCad": "1000", // what every buy cost, the base of total return
	"totalReturnCad": "287.5",
	"totalReturnPct": "0.2875",
	"awaitingPrice": 0, // Holdings left out: no close yet
	"awaitingUsdCad": 0, // Holdings left out: no USD/CAD rate yet
	"realizedCadThisYear": "80",
	"cash": { "totalCad": "1492.5", "awaitingUsdCad": 0, "uncountable": 0 }, // null with no cash start
	"accounts": [{ "id": "…", "name": "TFSA", "valueCad": "795" }]
}
```

`GET /api/v1/portfolio/value-history` — `points` (`date`, `valueCad`, `costCad`, `partial`), oldest
first, rounded to cents. There is one point per trading day for the last year and one per week
before that. `partial` marks a date when a Holding had no price and was left out of the value.
`earlierHistoryNotCharted` is `true` when Transactions go back further than the stored closes.

`GET /api/v1/dividends` — `dividends` (newest first, each with its amount in CAD as `cad`), `months`
(the last six), `thisYear` and `last12Months`. `startDate` / `endDate` and `limit` narrow only
`dividends`; the totals always count every Dividend.

`GET /api/v1/could-buy?accountId=…&securityId=…` — the `shares` the Account's Cash buys at the
Security's `latestClose`, converted at the latest USD/CAD when the currencies differ. Both
parameters are required. `shares` is `null` when there is no close or no Cash above zero.

### Watchlist and alerts

`GET /api/v1/watchlist` — each entry with its latest close, target price, change since added and
distance from the target. `shownTarget` and `shownBaseline` are in the latest close's share terms.

`GET /api/v1/alerts` — armed first, then fired, newest first. `shownPrice` is the alert price in
today's share terms.

### Series dates

`closes`, `fx-rates` and `value-history` take `startDate` / `endDate` (given together) and have no
row limit. Without them they answer the last year.
