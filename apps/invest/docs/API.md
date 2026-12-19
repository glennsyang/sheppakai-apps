# External API (`/api/v1`)

A JSON API for using Invest from outside the web UI, such as a personal assistant or a script.
Authentication, the response envelope, error codes, CORS and what's out of scope are shared with the
other apps and documented in [docs/API_CONVENTIONS.md](../../../docs/API_CONVENTIONS.md). This file
covers what's specific to Invest. Terms are the ones in [GLOSSARY.md](../GLOSSARY.md).

## Keys

- Created and revoked by an admin from **Admin → API keys** (`/admin/api-keys`).
- **Admin → API logs** (`/admin/api-logs`) shows the audit trail of writes: every one that got past
  the key check and had a valid body, whether it was saved or refused.
- A key's scopes can't be changed. To add one, create a new key and revoke the old one.
- Each key may make 100 requests a minute.
- Banning or demoting an admin disables every key they own.

**Licence:** closes and FX rates come from EODHD, whose personal licence allows one viewer. Give
keys only to your own tools, and don't republish what they read.

## Data visibility

A key acts as the user who owns it:

- Accounts, Transactions, Watchlist entries and Alerts are that user's only. Another user's id
  answers `404`, the same as one that doesn't exist.
- Securities, their closes and Splits, and FX rates are shared by every user. Changing a Split
  changes every user's Holdings, as it does in the web UI.

## Scopes

| Scope                | Grants                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts:read`      | `GET /accounts`, `GET /accounts/{id}`                                                                                                           |
| `accounts:write`     | `POST /accounts`, `PATCH /accounts/{id}`, `DELETE /accounts/{id}`, `PUT /accounts/{id}/cash-start`, `DELETE /accounts/{id}/cash-start`          |
| `transactions:read`  | `GET /transactions`, `GET /transactions/{id}`                                                                                                   |
| `transactions:write` | `POST /transactions`, `PATCH /transactions/{id}`, `DELETE /transactions/{id}`                                                                   |
| `securities:read`    | `GET /securities`, `GET /securities/{id}`, `GET /securities/{id}/closes`, `GET /securities/{id}/splits`, `GET /splits/pending`, `GET /fx-rates` |
| `securities:write`   | `POST /securities`, `POST /splits`, `PATCH /splits/{id}`, `DELETE /splits/{id}`, `POST /splits/{id}/accept`, `POST /splits/{id}/dismiss`        |
| `securities:search`  | `GET /securities/search`                                                                                                                        |
| `portfolio:read`     | `GET /holdings`, `GET /portfolio`, `GET /portfolio/value-history`, `GET /dividends`, `GET /could-buy`                                           |
| `watchlist:read`     | `GET /watchlist`                                                                                                                                |
| `watchlist:write`    | `POST /watchlist`, `PATCH /watchlist/{id}`, `DELETE /watchlist/{id}`                                                                            |
| `alerts:read`        | `GET /alerts`                                                                                                                                   |
| `alerts:write`       | `POST /alerts`, `POST /alerts/{id}/rearm`, `DELETE /alerts/{id}`                                                                                |

A `:write` scope includes deletes, but not the matching `:read` routes. It still shows what it
changes: a write answers the whole saved record (an Account with its Cash, a Transaction with its
realized gain), so a `:write` key can see any record whose id it has.

**Provider calls:** `securities:search` (every search) and `securities:write` (adding a new Security
starts its Backfill) use the market data providers' daily call allowance, which the Daily update
needs too. Leave them off a key that doesn't need them. No other route calls a provider.

## Values

- Money, quantities and rates are answered as decimal strings (`"138.5"`), never JSON numbers.
  Requests may send either.
- Percentages are fractions: `"0.05"` is 5%.
- Dates are `YYYY-MM-DD`.
- `null` means not known, never zero: a Security awaiting its first close, or an Account with no
  cash start.
- `…Native` is in the Security's own currency and `…Cad` is in CAD.
- Prices are the stored closes from the last Daily update.

## Writes

- Send `Content-Type: application/json` with every write, even one with no body (a delete, accept,
  dismiss or re-arm). Without it the request is refused with a plain-text `403`.
- A create answers `201`, any other write `200`. Both answer the saved record as the read routes
  show it. A delete answers `{ "id": "…" }`, and so does a write that was saved but whose record
  couldn't be read back: don't send it again.
- A `PATCH` changes only the fields sent, and needs at least one.
- An unknown field, or one that belongs to another Transaction type, answers `400`.
- An Account or Security named in the body that doesn't exist (or an Account that isn't the key
  owner's) answers `404`.

```bash
curl -X DELETE -H "Authorization: Bearer <key>" -H "Content-Type: application/json" \
  "https://invest.example.com/api/v1/alerts/<id>"
```

A write that breaks a rule answers `409` with `code` `conflict` and one of these in `error.reason`:

| `error.reason`          | Meaning                                                                          |
| ----------------------- | -------------------------------------------------------------------------------- |
| `cash_start_set`        | The base currency can't change while the Account has a cash start                |
| `has_cash_transactions` | The base currency can't change while the Account has Cash transactions           |
| `has_transactions`      | An Account with Transactions can't be deleted                                    |
| `below_zero`            | It would take a Holding below zero at some point (Transactions and Splits)       |
| `no_prior_buy`          | A Dividend needs a Buy of its Security in the same Account on or before its date |
| `duplicate`             | An identical Transaction is already recorded                                     |
| `type_change`           | A Transaction can't change kind; only `buy` and `sell` can swap                  |
| `no_fx_rate`            | No `fxRate` was sent and no USD/CAD is stored for that date or earlier           |
| `no_cash_start`         | Cash can't be set on an Account with no cash start                               |
| `before_cash_start`     | A Cash correction can't be dated before the cash start                           |
| `cash_not_countable`    | The Account's Cash can't be worked out (a CAD Transaction in a USD Account)      |
| `split_exists`          | The Security already has a Split on that date                                    |
| `not_pending`           | The Split was already accepted or dismissed                                      |
| `already_watched`       | The Security is already on the Watchlist                                         |
| `already_armed`         | Only a fired Alert can be re-armed                                               |
| `tracked_cap`           | It would track one Security too many for the Daily update                        |

## Endpoints

```bash
curl -H "Authorization: Bearer <key>" "https://invest.example.com/api/v1/portfolio"
```

### Accounts

`GET /api/v1/accounts` — every Account by name: `id`, `name`, `type`, `baseCurrency`, `cashStart`
(`{ date, amount }` or `null`) and `cash` in the base currency.

`GET /api/v1/accounts/{id}` — one Account.

`POST /api/v1/accounts` — `name`, `type` (`tfsa`, `rrsp`, `fhsa`, `non_registered` or `other`) and
`baseCurrency` (`CAD` or `USD`). `PATCH /api/v1/accounts/{id}` takes any of them.

`DELETE /api/v1/accounts/{id}` — only one with no Transactions.

`PUT /api/v1/accounts/{id}/cash-start` — `date` and the opening `amount`; Cash is counted from then.
`DELETE` on the same path clears it, so the Account shows no Cash.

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

`POST /api/v1/transactions` — every type needs `type`, `accountId` and `date`, and may have a
`note`:

| `type`                  | Also needs                             | Optional                   |
| ----------------------- | -------------------------------------- | -------------------------- |
| `buy`, `sell`           | `securityId`, `quantity`, `price`      | `commission`, `fxRate`     |
| `dividend`              | `securityId`, `amount` (net, received) | `withholdingTax`, `fxRate` |
| `deposit`, `withdrawal` | `amount`, in the base currency         |                            |
| `cash_correction`       | `amount`, the Cash to set              |                            |

```bash
curl -X POST -H "Authorization: Bearer <key>" -H "Content-Type: application/json" \
  -d '{"type":"buy","accountId":"…","securityId":"…","date":"2026-12-01","quantity":2,"price":"250.10"}' \
  "https://invest.example.com/api/v1/transactions"
```

- **`fxRate`** is CAD for one USD. Left out, it is the stored USD/CAD for the date, or the latest
  one before it; the answer shows the rate used. It is always 1 for a CAD Security.
- **Duplicates:** one with the same Account, Security, type, date, and quantity and price (or
  amount) as a stored Transaction is refused, so a retry is safe. Send `"allowDuplicate": true` when
  it really happened twice. Cash corrections are never duplicates.

`PATCH /api/v1/transactions/{id}` — any of the fields its type takes. The stored `fxRate` stays when
the date changes; moving from a CAD to a USD Security needs a new one. Changing a Cash correction's
date or Account needs its `amount` again.

`DELETE /api/v1/transactions/{id}` — any type.

### Securities and market data

`GET /api/v1/securities` — every Security by ticker: `id`, `ticker`, `market`, `name`, `type`,
`currency`, `isin`.

`GET /api/v1/securities/{id}` — one, with `latestClose` (`date`, `close`, `change`, `changePct`, in
today's share terms) or `null` while awaiting a price.

`GET /api/v1/securities/{id}/closes` — daily closes, oldest first: `close` as traded and
`adjustedClose` in today's share terms, so a Split is no cliff.

`GET /api/v1/securities/{id}/splits` — its applied and pending Splits, newest first.

`GET /api/v1/splits/pending` — every Pending split, with its Security.

`GET /api/v1/securities/search?q=…` — asks the provider for a ticker or company name. Answers
`results` and `callsLeft`, the calls left today (`null` if unknown). When the provider can't answer,
`error.reason` is `provider_limit` (`429`: today's calls are used up, unlike a `429` for the key's
own limit, which has no reason), `provider_refused` or `provider_not_supported` (`502`), or
`provider_unavailable` (`503`).

`POST /api/v1/securities` — adds a search result, posted back as it is: `ticker`, `market` (`TSX` or
`US`), `name`, `type` (`stock` or `etf`), `currency` and `isin` (optional). Answers `200` with the
Security and `created`, which is `false` when that ticker and market were already stored. A new
one's closes and Splits arrive shortly after. A Security can't be deleted or edited and the values
aren't checked with the provider, so don't make them up.

`POST /api/v1/splits` — `securityId`, `exDate`, and `numerator` new shares for every `denominator`
old ones. `PATCH /api/v1/splits/{id}` takes any but `securityId`. Editing a provider's Split
replaces it with your own, so the answer has a new `id`.

`DELETE /api/v1/splits/{id}` — the Daily update won't bring it back.

`POST /api/v1/splits/{id}/accept` and `POST /api/v1/splits/{id}/dismiss` — review a Pending split.
No body.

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

`POST /api/v1/watchlist` — `securityId`, and optionally `targetPrice`, `note` and `alsoAlert` (also
arm an Alert for a close at or below the target price). `PATCH /api/v1/watchlist/{id}` takes
`targetPrice` and `note`; `null` clears one. A new target price moves the Alert while it is armed.

`DELETE /api/v1/watchlist/{id}` — its Alerts stay.

`GET /api/v1/alerts` — armed first, then fired, newest first. `shownPrice` is the alert price in
today's share terms.

`POST /api/v1/alerts` — `securityId`, `direction` (`at_or_above` or `at_or_below`) and `price`.

`POST /api/v1/alerts/{id}/rearm` — arms a fired Alert again. No body.

`DELETE /api/v1/alerts/{id}` — armed or fired.

Creating or re-arming an Alert, and every Watchlist create or edit, also answers `alreadyMet`: the
stored close (`{ date, close }`) that already meets the Alert, or `null`. It is still saved, and
fires at the next Daily update.

### Series dates

`closes`, `fx-rates` and `value-history` take `startDate` / `endDate` (given together) and have no
row limit. Without them they answer the last year.
