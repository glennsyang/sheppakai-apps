# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Installable PWA (`static/manifest.json`, standalone, portrait-primary). Used on both phone and
desktop.

## Users

One person: the owner, tracking their own stocks and ETFs on the TSX and US markets across several
accounts (TFSA, RRSP, non-registered, US brokerage). Invite-only; public sign-up is off, and the
EODHD personal licence allows one viewer.

They open it in three situations:

- **Quick phone glance**: portfolio value, today's change, and whether an alert fired.
- **Desktop review**: sitting down to go through holdings, total return, dividends and charts.
- **Data entry after trades**: entering a buy, sell or dividend by hand right after it happens, or
  importing a Wealthsimple activity export.

## Product Purpose

Shows what is held across every account, what it is worth in CAD, how it has performed (total return
including realized gains and dividends), and which securities are being watched before buying.
Success: the owner trusts the numbers enough to stop checking each brokerage separately.

## Positioning

- **One view, all accounts.** Every account and broker rolled up in the reporting currency (CAD) in
  one place, which no single brokerage app offers.
- **Calm, not a trading app.** Daily closes only, fetched once a day. No live tickers, no intraday
  noise, nothing that nudges toward trading.
- **Owned and private.** Self-hosted on the owner's own Fly app; their data, no ads, no upsell.

## Operating Context

- Transactions are entered by hand or imported; Holdings and Cash are always derived from them,
  never entered.
- A Daily update runs each evening at the Daily update time (8 pm unless an admin sets it), pulling
  closes, USD/CAD and splits. Pages never call the market data provider, except to search for and
  add a Security.
- Alerts arrive by email and Push Notification (Web Push); the dashboard shows the ones that fired
  at the latest run.
- Terminology is fixed by `GLOSSARY.md` (Account, Portfolio, Security, Holding, Split, Pending
  split, Reporting currency, Native currency, FX rate, Cost, Average cost, Realized gain, Total
  return, Watchlist, Alert). UI copy uses those words and avoids the listed alternatives.

## Capabilities and Constraints

- Pages: Dashboard (tiles, Holdings table, Portfolio value chart, Dividends tab, Watchlist tab,
  fired alerts, pending splits), Accounts (with Cash), Transactions, Brokerage import, Securities
  list and Security page, Alerts, Profile, Admin (users, API keys and logs, App settings).
- What could I buy: how many shares an Account's Cash covers. AI analysis: Claude researches a
  Watchlist entry on request, within a daily limit; an admin can turn it off.
- External API under `src/routes/api/v1`, for the owner's own tools.
- Markets: TSX and US only; currencies CAD and USD; stocks and ETFs only.
- Money is exact decimals; cents only for display. A foreign holding shows return in its native
  currency (price only) and in CAD.
- Missing data is shown honestly: a Holding with no close is "awaiting price" and left out of
  totals, never valued at 0; a USD one without a stored rate shows "awaiting USD/CAD".
- Daily-close data only; no intraday prices.

## Brand Commitments

- Name: **Sheppakai Invest** (short name "Invest"). Existing `BrandMark` component and PWA icons in
  `static/icons/`.
- Part of the Sheppakai family by name only: Invest is free to have its own visual identity,
  separate from budget, mealplanner and synapse.

## Evidence on Hand

Real personal data only, behind sign-in. No testimonials, customers, press, benchmarks or pricing
exist; future work must not invent them.

## Product Principles

1. **Trust the number.** Every figure is exact, sourced and honest about what is missing or
   estimated (awaiting price, split-adjusted, partial chart range).
2. **Glanceable first, deep on demand.** The phone glance answers "how am I doing, did anything
   fire" in seconds; detail lives one tap away for the desktop review.
3. **Calm over urgency.** Daily cadence, no trading prompts, no alarm colours for ordinary moves.
4. **Fast entry.** Recording a trade right after it happens should take less than a minute.
5. **One person's tool.** No social, sharing, onboarding funnels or growth features.
