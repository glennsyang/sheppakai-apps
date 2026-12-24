# Sheppakai Invest — Claude Code Guide

A personal investment tracker for one user: stocks and ETFs on the TSX and US markets across several
accounts, valued in CAD. Transactions are entered by hand or brought in by the Brokerage import, and
Holdings and Cash are always derived from them. A once-a-day Daily update pulls closes, USD/CAD and
splits from a Market data provider into local tables. v1 spec: GitHub issue #459.

Read `GLOSSARY.md` before naming anything, and the ADRs in `docs/adr/` before touching FX or
Security identity:

- `docs/adr/0001-per-transaction-fixed-fx-rate.md`
- `docs/adr/0002-security-identity-ticker-and-market.md`
- `docs/adr/0003-cash-counted-from-a-cash-start.md`

---

## Tech Stack

Same stack as `apps/budget`; this app started as a copy of budget's auth and admin scaffolding.

| Concern    | Choice                                                               |
| ---------- | -------------------------------------------------------------------- |
| Framework  | SvelteKit + TypeScript                                               |
| Database   | SQLite via Drizzle ORM (`better-sqlite3`), **snake_case** columns    |
| Auth       | better-auth v1 + `admin` + passkeys + API keys, via `createAppAuth`  |
| UI         | shadcn-svelte (bits-ui) + Tailwind CSS v4                            |
| Charts     | `layerchart` + `d3-scale`/`d3-shape`                                 |
| Data table | `@tanstack/svelte-table`                                             |
| Forms      | sveltekit-superforms v3 + Zod v4                                     |
| Errors     | Sentry (`@sentry/sveltekit`), project `sheppakai-invest`, off in dev |
| Testing    | Vitest v5, colocated `*.test.ts`; DB tests use `test-db.ts`          |
| Linting    | oxlint + oxfmt, `fallow dead-code`                                   |

---

## Non-Negotiable Conventions

- **Never use `console.log`** — import `logger` from `#lib/server/logger.js`.
- Env comes from **`$app/env/private`** / **`$app/env/public`**, and `building`/`dev` from
  **`$app/env`** (SvelteKit 3). Don't "fix" them to `$env/*` or `$app/environment`.
- Imports use `#lib/...` (package.json `imports`), not `$lib`.
- Re-throw SvelteKit redirects in auth/action catch blocks: `if (isRedirect(err)) throw err`.
- Load and action error handling follows `docs/ERROR_HANDLING_POLICY.md` at the repo root.
- Single user: EODHD's personal licence allows one viewer, so `/api/v1` keys go only to the user's
  own tools.
- `/api/v1` routes read and write through the same server modules as the pages (`holdings/`,
  `accounts.ts`, `transactions.ts`, `splits.ts`, `alerts.ts`, `watchlist.ts`, `securities.ts`),
  never a copy. Amounts are answered as decimal strings.
- Pages and API routes never call the Market data provider, except Security search
  (`searchSecurities`) and the Backfill of a Security just added (`addSecurity`), both in
  `src/lib/server/securities.ts`.

---

## Environment

Invest-only variables are in `docs/ENVIRONMENT.md`. `MARKET_DATA_PROVIDERS` lists the enabled
providers in order (default `fake`; prod `eodhd,alphavantage`). Each enabled real provider needs its
API key (`EODHD_API_KEY` for `eodhd`, `ALPHA_VANTAGE_API_KEY` for `alphavantage`), at least one must
be enabled, and `alphavantage` may not be first; those rules live in `resolveMarketDataConfig`
(`market-data/config.ts`), run from the `init` hook in `src/hooks.server.ts`, so a bad env
combination stops the server starting. Saved App settings that break a rule (or can't be read) never
do: `marketDataProviders()` logs an error and uses the env values instead.

**App settings** (glossary): `MARKET_DATA_PROVIDERS`, `EODHD_DAILY_CALL_LIMIT`,
`ALPHA_VANTAGE_DAILY_CALL_LIMIT` and `MAX_TRACKED_SECURITIES` are only defaults. The single-row
`app_settings` table (migration 0015, one nullable column each, plus `updated_at` / `updated_by`)
overrides them; null means "use the env value". The table also holds `daily_update_hour` (migration
0016), the Daily update time, which has no env variable: null means 8 pm, and `ai_analysis_provider`
(migration 0020; null means `AI_ANALYSIS_PROVIDER`). Never import those five from
`$app/env/private`: read them through `src/lib/server/app-settings.ts` (`getAppSettings()`,
`maxTrackedSecurities()`, `marketDataProviders()`, `dailyUpdateHour()`, `aiAnalysisProvider()`).
Admin → Settings (`/admin/settings`, superforms, admin-only) saves them with `saveAppSettings`,
which refuses (nothing saved) when the providers break a rule or the AI analysis provider is
`claude` with no `ANTHROPIC_API_KEY`, the message shown on that setting's field. A cap below the
tracked count saves with a `warning`; nothing is removed. `getMarketData()` rebuilds the seam when
the effective providers or limits change.

---

## Market data

- `getMarketData()` (`src/lib/server/market-data/index.ts`) is the only way to reach a provider. It
  wraps the adapters App settings enable (`fake.ts`, `eodhd.ts`, `alphavantage.ts`), in that order,
  in `seam.ts`, which never throws (results are
  `ok | notSupported | rateLimited | authFailed | unavailable`) and filters search to TSX / US, CAD
  / USD, stock / ETF.
- The seam routes each operation across its ordered providers (`routes`, default: all, in order):
  the first `ok` wins; `rateLimited`, `unavailable` and `authFailed` move on to the next, and
  `notSupported` too for search and closes (not USD/CAD). Splits and a Backfill
  (`{ backfill: true }`, a series with nothing stored) ask only the first provider. A provider that
  answers `authFailed` isn't asked again until the next UTC day. A failure lists every provider
  tried (`attempts`); so does an `ok` that came after a failure.
- Each provider has its own local call budget (`provider_call_count`, one row per provider and UTC
  day; rows from before migration 0012 are `eodhd`'s), capped at its daily limit (App settings;
  defaults `EODHD_DAILY_CALL_LIMIT` 20, `ALPHA_VANTAGE_DAILY_CALL_LIMIT` 25; the fake's is 20).
  `callsLeftByProvider()` reports each; `callsLeft()` (the picker's number) adds up the providers
  search tries.
- `eodhd.ts` derives symbols from `{ticker, market}` (`BRK.B` + `US` → `BRK-B.US`, USD/CAD →
  `USDCAD.FOREX`) and maps HTTP 401 → `authFailed`, 402 / 429 → `rateLimited`, 403 / 404 →
  `notSupported`, anything else → `unavailable`. Result `detail`s are logged, so they never carry
  the API key. Its tests replay recorded payloads from `market-data/fixtures/eodhd/`; no live calls.
- `alphavantage.ts` is the fallback for closes, USD/CAD and search (never first, so never splits or
  a Backfill). Symbols: TSX → `TICKER.TRT`, US → the bare ticker, a share class with a hyphen both
  ways (`BRK.B` ↔ `BRK-B`, shared with EODHD in `ticker-spelling.ts`); search region `Toronto` → TSX
  (`.TRT` stripped), `United States` → US. It answers HTTP 200 for its own errors, so the body
  decides: `Error Message` → `notSupported`, `Information` / `Note` → `rateLimited` only for the
  daily limit, `unavailable` for the per-second throttle or any other notice (wording unconfirmed
  live). It can't detect a bad key, so never `authFailed`. Calls are paced at least 1.2 s apart (the
  free plan throttles more than one a second). Daily series are compact (last 100 trading days): a
  catch-up that would miss a weekday before them is `notSupported`, never a gap (weekends don't
  count, as Alpha Vantage's USD/CAD has none). Split factors are decimals: whole → n:1, otherwise
  kept as is, so they wait as Pending splits. Tests replay `market-data/fixtures/alphavantage/`.
- The shared security picker is `#lib/components/SecurityPicker.svelte`. A page that shows it
  spreads `securityPickerActions` into its actions and `await loadSecurityPicker()` into its load
  (`src/lib/server/actions/security-picker.ts`). Picking (`addSecurity`) dedupes on
  `{ticker, market}` and calls `backfillNewSecurity` (`src/lib/server/daily-update.ts`,
  fire-and-forget, never rejects) only for a new Security.

---

## Daily update

- `POST /api/cron/daily-update` (`createCronHandler`, owns the account's single Sentry cron monitor)
  runs `runDailyUpdate` (`src/lib/server/daily-update.ts`); `invest-daily-update.yml` calls it every
  hour at :05 through `cron-trigger.yml`, whose jq-check fails on `stoppedBy`.
- **Daily update time** (an App setting, `dailyUpdateHour`, 18–23 in `APP_TIME_ZONE`, null = 8 pm):
  the endpoint's `plan` (`planDailyUpdate`, `src/lib/server/daily-update-time.ts`) runs the update
  only on the first trigger at or after that hour on an `APP_TIME_ZONE` day not yet claimed; other
  triggers answer a 200 no-op `{ result: { skipped } }` with no Sentry check-in. A run claims its
  day in `daily_update_day` (migration 0017, primary key = the day) before any provider call, so a
  run that fails or is cut short by a restart still counts as the day's run: no retry, tomorrow's
  run catches up (decided on #574). `workflow_dispatch` sends `{"force":true}`: it runs at once and
  counts as that day's run. No two runs overlap: the workflow has a `concurrency` group, and the
  plan answers `skipped: 'running'` while a run is in progress (`runClaimedDailyUpdate` releases
  it). The gating is the pure `dailyUpdateDue` (`src/lib/daily-update-time.ts`), which reads zones
  through `Intl`, never a fixed offset. Each check-in sends the monitor schedule `0 <hour> * * *`
  with `timezone: APP_TIME_ZONE`, so a changed time reaches Sentry by upsert. When the day's run was
  forced before the saved hour, the trigger in that hour sends one `ok` check-in for the slot. Known
  effect: moving the time later can leave Sentry expecting the old hour once (one possible missed
  alert) until the next run updates the schedule.
- Order: USD/CAD, on Sundays (UTC) each Tracked security's splits, then their closes. Splits come
  first because only the first provider serves them, so its day goes to them and the closes can fall
  through to the next provider. Each series goes from its newest stored date (inclusive) to today
  (UTC); an empty series backfills from a 2000-01-01 floor and keeps whatever the provider offers
  (the fake, like EODHD's free plan, offers one year). Checked live 2026-12-03: EODHD's free plan
  answers a `from` older than a year with HTTP 200 and the last year's rows, not an error; USD/CAD
  includes weekend rows.
- No retries beyond the seam's fallback. A series the seam answers `notSupported` / `unavailable` is
  skipped; one every provider was asked for and answered `rateLimited` / `authFailed` stops provider
  calls for the rest of the run (a Backfill or splits failing on the first provider alone doesn't,
  while others are enabled). A provider refusing our key is `logger.error` (Sentry) once per run,
  even when the next provider served. Splits are one series per Security. Alerts come last (below).
- Each run writes a `daily_update_run` row (`ok | partial | failed`, failed-series count, and
  `failures`: per failed series, the providers tried and why each failed, none for a series a
  stopped run never reached) and prunes rows older than 30 days. It logs calls left per provider.
  The app band (`PublicationStamp.svelte`, from `publication()` in the `(app)` layout load) shows
  the latest.
- Stored data: `security_close` and `fx_rate` (`priceQueries`). Transaction and Dividend dialogs
  pre-fill the FX rate through `createFxPrefill` (`#lib/fx.ts`): 1 for CAD, else the latest stored
  USD/CAD on or before the date (`fxRateOn`). A typed rate is never overwritten.
- The Tracked securities the run fetches come from `trackedSecurities()`
  (`src/lib/server/tracked-securities.ts`): held anywhere, with an armed Alert, or on the Watchlist.

---

## Alerts

- `alert` rows (`src/lib/server/alerts.ts`, `alertQueries`):
  `{direction: at_or_above | at_or_below, price, price_date, state: armed | fired, last_checked_date, fired_date, fired_close, fired_at}`.
  `price` is in the share terms of `price_date` (the day it was set); `closeMeetsAlert` puts it and
  a close in the terms of the later date with `closeInTermsOf`. `fired_close` is never adjusted.
- `writeAlert` creates, re-arms and deletes. Create / re-arm check the Tracked securities cap and
  set `last_checked_date` to the day before the newest stored close, so the next run checks that
  close onward; one the newest close already meets saves with a `warning` message (it fires at the
  next run). `null` (no close yet) checks only the newest close.
- In the run, after fetching (even after a stop), `checkArmedAlerts` checks each armed Alert against
  every stored close after `last_checked_date`, fires on the first that meets it (stamping
  `fired_at` with the run's start), then `notifyFiredAlerts` sends each owner one email and one Push
  Notification per Fired Alert (tapping it opens `/securities/<id>`), nothing on quiet days. Push
  and email always go to the same owners. Channels come from `alertNotifier()`
  (`src/lib/server/notifications/index.ts`): Brevo email always, push through the shared Push Sender
  (`src/lib/server/push/index.ts`) only while both VAPID keys are set. A failed send is
  `logger.error` (Sentry), no retry; the Alert stays fired. Tests inject a fake `AlertNotifier`.
- Dashboard: `alertsFiredAtLatestRun` (`fired_at` = latest run's `started_at`) as cards above the
  pending splits (`fired-alerts.svelte`); a bell on Holdings rows whose Security has an armed Alert.

---

## Watchlist

- `watchlist_entry` rows (`src/lib/server/watchlist.ts`, `watchlistQueries`), one per user and
  Security: `{target_price, target_price_date, note, added_date, baseline_date, baseline_close}`.
  The baseline is the close when added (newest on or before `added_date`); `null` while the Security
  has no close, then `fillWatchBaselines` fills it after the Backfill on pick and in each Daily
  update (after fetching, before alerts). A typed target price is in the share terms of the latest
  close (`today` with none); an edit that leaves the shown value keeps the stored one.
- `writeWatch` adds (Tracked securities cap, one per Security), edits and removes. "Also alert me"
  arms an _at or below_ Alert at the target price, in the target's share terms, through
  `applyAlertChange` (`writeAlert`'s body, taking the caller's transaction). Both pages answer
  through `handleAlertingWrite` (`src/lib/server/actions/alerting-write.ts`), so a met alert saves
  with the same `warning`. The entry keeps that Alert's id (`alert_id`, set null when it is deleted;
  migration 0009's `ON DELETE set null` is hand-added, as drizzle-kit drops it from `ADD COLUMN`): a
  new target moves it while armed (`repriceArmedAlert`), a cleared one leaves it. Removing an entry
  leaves its Alerts.
- Dashboard Watchlist tab (`watchlist-tab.svelte`, `add-watch-dialog.svelte` with the shared picker,
  `edit-watch-dialog.svelte`) from `watchlistForUser`: baseline and target split-adjusted to the
  latest close's terms, each with its own "split-adjusted" hint, change since added, the target's
  distance from the close. The load fetches it apart from the holdings, so the tab stays when they
  fail to load.

---

## AI analysis

- `runAiAnalysis` (`src/lib/server/ai-analysis/index.ts`) runs one for a user's Watchlist entry with
  the `analyst` passed in (pages pass `currentAnalyst()`; tests a `createFakeAnalyst()`, whose
  `requests` records what it was asked) and answers `ok | notFound | off | limitReached | failed`,
  never throwing. An `ai_analysis` row (migration 0019) already saved that `APP_TIME_ZONE` day is
  answered again without asking the analyst unless `runAgain`, and a call while one is running
  shares that run, so two presses pay once. At most `DAILY_AI_ANALYSIS_LIMIT` (5, fixed in code) a
  user a day, counted from saved rows plus runs in progress. All of this is per model: after a
  provider switch, the other's saved rows aren't shown again or counted. Failed runs don't count,
  nor do those of an entry removed since (its rows go with it). A failure saves nothing and is
  `logger.error` (Sentry).
- The analyst is sent stored data only (`analystRequest`, `request.ts`): prices in today's share
  terms (not the latest close's, as the Watchlist tab shows them), price stats (`price-stats.ts`),
  the note, every Holding in CAD, this Security's own with average cost, and total Cash. The row
  keeps the close, target and baseline sent, plus the model and prompt version. Raise
  `PROMPT_VERSION` when what is sent or asked changes. Rows go with their Watchlist entry
  (`ON DELETE cascade`).
- `claude.ts` asks Claude through `@sheppakai/shared/ai-research` (web search, 120 s timeout) with
  the prompts in `prompt.ts`. An answer that fails its Zod schema, a source link that isn't http(s)
  included, is a failure; a source its searches never returned is dropped.
- The **AI analysis provider** (`off | fake | claude`) is an App setting, by default
  `AI_ANALYSIS_PROVIDER` (prod `off`), read only through `aiAnalysisProvider()` in
  `app-settings.ts`, which answers `off` and logs an error for `claude` with no `ANTHROPIC_API_KEY`
  or when the App settings can't be read. Off hides Analyze and every saved AI analysis, but keeps
  the rows.
- Dashboard: the Watchlist row's Analyze form posts `?/analyze`, whose answer carries `analysis`
  beside `{ form }` for `ai-analysis-dialog.svelte`, which shows the close and Target price used and
  a Run again button.
- Saved ones are read through `latestStances` (the Watchlist rows' badges, by entry id) and
  `aiAnalysisHistory` (the Security page's list, newest first), whichever model made them. Both
  answer empty when the provider is off or the read fails (logged), so neither page fails. An
  answered Analyze updates its row's badge in the browser (`newerStance`), as the page isn't
  reloaded.

---

## Security page

- `/securities/[id]` (`securityPageForUser`, `src/lib/server/security-page.ts`) for any Security,
  held, watched or only alerted on; a detail page, so a missing one is `error(404)` and a failed
  read `error(500)`. Every price on it (latestClose, chart, target and alert lines, buy/sell
  markers) is in today's share terms via `closeInTermsOf`, except the AI analysis history's
  (`ai-analysis-history.svelte`), which stay as they were that day. The chart (`price-chart.svelte`)
  reuses the value chart's ranges (`pointsForRange`, `lastOfEachWeek`). Holdings come from
  `valuationForUser` rows.
- Linked from the Holdings table, Watchlist tab, Alerts page and Securities list. Split actions live
  in `src/lib/server/actions/split-actions.ts` (`splitEditActions`, `splitReviewActions`), shared
  with the Securities page and the dashboard, as is `#lib/components/SplitDialog.svelte`.

---

## Transactions and Holdings

- Amounts are decimal strings in TEXT columns, handled only through `#lib/decimal.ts` (big.js):
  quantity 6 dp, price, commission and dividend amounts 4 dp, FX rate 6 dp. Round to cents only for
  display (`formatMoney`). Never do arithmetic on a JS number.
- `src/lib/server/holdings/derive.ts` (`deriveHoldings`) turns Transactions and applied Splits into
  Holdings, in date order then `entry_order`. It is pure and never stored. A Split applies on its
  ex-date before that date's Transactions: quantity × ratio (6 dp, rounded down), cost unchanged.
  Every caller passes the applied Splits (`splitQueries.applied`); one left out makes stored
  post-split sells fail the guard.
- Splits (`security_split`, `src/lib/server/splits.ts`): rows are
  `{ex_date, numerator, denominator, source: provider | user, status: applied | pending | dismissed}`.
  The Daily update and the Backfill on pick fetch the provider's whole history and store only
  ex-dates with no row yet (`storeProviderSplits`): whole-number ratios apply unless that breaks the
  below-zero guard, others are Pending splits (dashboard cards, `acceptSplit` / `dismissSplit`). A
  new ex-date within 30 days of an untouched provider row the provider no longer reports is that
  split moved, and replaces it; one near a user-entered split waits as pending, so it never applies
  twice. The user adds, corrects and deletes Splits on the Securities page (`writeSplit`, guarded
  like Transactions); the user's changes never rewrite or delete a provider row, only leave it
  `dismissed`, so it never comes back. Closes stay raw: `closeInTermsOf` divides a close by the
  ratio of any Split between its date and the date it is valued on (valuation, daily change, chart).
- Every Transaction write goes through `writeTransaction` (`src/lib/server/transactions.ts`), which
  runs in one SQLite transaction and refuses a change that takes a Holding below zero at any point
  (Splits included) or breaks the Tracked securities cap (`src/lib/server/tracked-securities.ts`,
  which armed Alerts and Watchlist entries count toward).
- An Account with Transactions can't be deleted (409 from `deleteAccount`).
- A Dividend is an `investment_transaction` row of type `dividend`: net `amount` received and
  `withholding_tax` (info only), with quantity / price / commission at zero. It has its own form
  (`createDividend` / `updateDividend`, `dividend-dialog.svelte`); the write guard refuses one with
  no Buy of its Security in its Account on or before its date, and `deriveHoldings` adds its net
  amount to the Holding's `dividendsNative` / `dividendsCad` (total return inputs).
- The dashboard's tiles and Holdings table come from `valuationForUser`
  (`src/lib/server/holdings/index.ts`) and the pure `valueHoldings`
  (`src/lib/server/holdings/valuation.ts`, rules in its header comment). Daily change compares the
  portfolio's two newest close dates, each position as derived from the Transactions up to that
  date, so shares bought or sold in between count from or to their own price, and on a US-only
  holiday a US Holding shows only the currency move. The Backfill on pick stops at the newest close
  already stored, so a new Security never moves those dates ahead of the rest. A Holding with no
  close is awaiting price and left out of the totals, never valued at 0; a USD one with a close but
  no stored USD/CAD keeps its native figures and shows "awaiting USD/CAD".
- The dashboard's Portfolio value chart (`value-chart.svelte`) comes from `valueHistoryForUser` and
  the pure `buildValueHistory` (`src/lib/server/holdings/value-history.ts`, rules in its header
  comment): CAD Value and Cost on each stored close date, recomputed at load, never stored. The load
  sends daily points for the last year and weekly ones for everything; `pointsForRange`
  (`#lib/value-chart.ts`) slices them per range on the client. Cost counts every held Holding, so it
  steps only on buys and sells; one with no close (or USD/CAD) that old is left out of Value only,
  and its points are marked `partial` so the chart footnotes the range.
- The dashboard's Dividends tab comes from `dividendsForUser` (`src/lib/server/dividends.ts`) and
  the pure `summarizeDividends` (`src/lib/dividends.ts`), as of today in `APP_TIME_ZONE`.

---

## Cash

- An Account's cash start is two nullable columns on `investment_account` (`cash_start_date`,
  `cash_start_amount`, base currency), set and cleared on the Accounts page (`setCashStart` /
  `clearCashStart`, `cash-start-dialog.svelte`). An Account with none shows no Cash, never $0.
- Cash is derived, never stored, by the pure `deriveCash` (`src/lib/server/holdings/cash.ts`, ADR
  0003): opening amount, plus Deposits, Sells (after Commission) and Dividends (net), minus
  Withdrawals and Buys (including Commission), plus Cash corrections, each dated on or after the
  cash start. A USD Transaction in a CAD Account converts at its own FX rate; a CAD one in a USD
  Account has no USD rate, so that Account shows no Cash. In `holdings/index.ts`,
  `cashByAccountForUser` gives each Account's Cash and `cashTotalForUser` the dashboard's CAD total
  (`totalCashCad`, a USD Account at the latest USD/CAD; one awaiting USD/CAD or whose Cash can't be
  worked out is left out and counted, never dropped silently). `updateAccount` refuses (409) a base
  currency change while a cash start is set, or the Account has any Cash transaction, as those
  amounts are in the old currency. Below zero is red (`formatCash`, `#lib/cash.ts`), never refused:
  the Transaction write guard never looks at Cash, and Cash never enters Cost, Average cost,
  Realized gain or Total return.
- Deposit, Withdrawal and Cash correction (`CASH_TRANSACTION_TYPES`, `#lib/transactions.ts`) are
  `investment_transaction` rows with `security_id` null (migration 0013), an FX rate of 1 and only
  an `amount` in the Account's base currency. They go through `writeTransaction` like any other
  (`resolveCashValues`), skip the Holdings and cap guards, and the derivation queries
  (`allForDerivation`, `forDerivationByUserId`) leave them out, so `HoldingTransaction` is only ever
  a Buy, Sell or Dividend. The Accounts page adds them ("Add cash", "Remove cash", "Set cash to",
  `createCashTransaction`, shown once a cash start is set); the Transactions page lists, edits
  (`updateCashTransaction`) and deletes them, all through
  `#lib/components/CashTransactionDialog.svelte`.
- A Cash correction stores the difference between the Cash typed and `cashBefore` (Cash from
  Transactions on earlier dates, or on its date with a lower `entry_order`); later Transactions
  still move it, and an earlier one added afterwards is not undone. It is refused (409) with no cash
  start, dated before it, or when Cash can't be counted. Its edit form shows the Cash it set
  (`cashCorrectionTargetsForUser`, the list's `cashTo`; null once the cash start moves past it). A
  Transaction never changes kind on edit (Buy/Sell, Dividend and each Cash type are separate).
- What could I buy: the pure `sharesCashBuys` (`holdings/cash.ts`) gives the shares an Account's
  Cash buys at a Security's latest close, 6 dp rounded down, Commission zero, converting at the
  latest USD/CAD when the currencies differ; `null` with no close, no cash start, Cash ≤ 0 or no
  USD/CAD. `couldBuyForUser` (`holdings/index.ts`) picks the Account from the page's `?buyWith=`
  (else the only one with Cash above zero, else none). Both the dashboard load (each Watchlist row's
  `couldBuy`) and the Security page load (`couldBuy.shares`) call it through `loadCouldBuy`
  (`src/lib/server/could-buy.ts`), which logs a failure and shows nothing rather than failing the
  page. `#lib/components/BuyWithPicker.svelte` sets `buyWith` with `goto`, which reruns the load.

---

## Brokerage import

- `/transactions/import` brings in a Wealthsimple activity export
  (`src/lib/server/brokerage-import/`). The pure `planImport` (`plan.ts`) takes the export's text
  and an `ImportSnapshot` (links, Accounts, Securities, every user's recorded Buys/Sells/Dividends,
  applied Splits, Securities tracked apart from Holdings, the cap, and the preview's choices) and
  returns a preview: each row `new`, `near` (possibly recorded), `recorded`, `needsSecurity` or
  `skipped` (with a reason). `Trade`/`BUY` → Buy (quantity, unit price, commission), `Trade`/`SELL`
  → Sell (the size of its negative quantity), `Dividend` → Dividend (net cash amount, effective
  date), `MoneyMovement`/`EFT` → Deposit or Withdrawal by its description (`Deposit`,
  `Withdrawal …`; both share the type, so a sign that disagrees is a reversal, skipped; the size is
  stored, `security_id` null). A reinvestment Buy isn't marked: it's an ordinary Buy a day or two
  after its Dividend. Symbols lose `.TO` and match `{ticker, market}` by currency (CAD → TSX, USD →
  US). A row exactly matching a recorded Transaction (Account, date, type, Security, quantity,
  cash = quantity × price + commission or the Dividend amount) is `recorded`; failing that, one with
  the same Account, Security, type and cash within 3 days is `near` and skipped unless kept. Each
  recorded Transaction absorbs one row: exact matches first, then near matches closest first.
  Recorded Deposits and Withdrawals (the snapshot's `cashTransactions`, the user's own) are matched
  too. USD rows (the user trades on the TSX only, #565) and other types (e.g.
  `LegacyCorporateAction`) are `skipped`.
- Choices (`ImportChoices`): `links`, `securities` (a Security picked for an export symbol with
  none, applied to every row with it, refused unless priced in the row's currency; the plan's
  `picks` lists those it applied) and `decisions` (keep / skip by line and the status chosen under,
  so a choice made for a `new` row never keeps one that has become `near`). Only accounts with rows
  that can be added or are recorded need a link. The page shows the shared picker in a dialog
  (`securityPickerActions`), so a new Security is added and Backfilled on pick, before the import is
  confirmed. Rule flags: kept rows are checked in import order (`importedTransactions`) with the
  write guard's rules (below zero, Dividend with no prior Buy, the Tracked securities cap via the
  pure `tracked-cap.ts`); a breaking row gets a `flag` and is left out of the checks after it.
  Deposits and Withdrawals skip those checks (`importedTransactions` holds only Buys, Sells and
  Dividends; `keptRows` holds every kept row, which `applyImport` saves) and are flagged only going
  into a non-CAD Account. Any changed choice needs "Update preview", and Import stays disabled while
  a kept row is flagged.
- `brokerage_account_link` (migration 0014) maps a Wealthsimple account id to an Account. The
  preview lists only accounts with rows to import; a stored link (`linked`) is shown, never changed,
  and one picked in the preview (`chosen`) is stored only when the import is confirmed. A sign the
  row type doesn't expect (a reversal: a negative Buy, Dividend or Deposit, a positive Sell or
  Withdrawal) is skipped, never flipped. `confirmImport` plans again and runs `applyImport` in one
  database transaction: refused (nothing saved, links included) while a listed account is unlinked,
  a kept row is flagged, or the kept rows together fail `checkHoldings` (below zero, Dividend with
  no prior Buy, Tracked securities cap). The upload is read in memory only; the confirm step posts
  the text back (superforms `dataType: 'json'`). Tests use the anonymised fixtures
  `fixtures/wealthsimple-drip.csv` (Buys and Dividends) and `fixtures/wealthsimple-sells-cash.csv`
  (Deposit, Buy, Withdrawal, Sells, a name change).

---

## Auth

- `src/lib/server/auth.ts` — `createAppAuth` from `@sheppakai/shared/auth-config` (invite-only,
  `ALLOWED_EMAILS` gate, admin plugin, passkeys because the `passkey` table is registered).
- `src/hooks.server.ts` — `createServerHandle` guards the whole `(app)` route group.
- Auth pages (`(auth)/*`) bind `@sheppakai/shared/auth-route-actions` through
  `src/lib/server/auth-route-actions.ts`. Profile and admin users use the shared `profile-actions`
  and `admin-user-actions`.
- Admin checks: `src/lib/server/actions/auth-guard.ts` (`ADMIN_USER_IDS`),
  `src/lib/server/actions/admin-guard.ts` (`adminFormAction`).
- External API (`docs/API.md`): keys are made in Admin → API keys and checked by `requireApiKey`
  (`src/lib/server/api/`). Every `GET` is built with `readRoute` and every write with `writeRoute`,
  which check the key's scope, validate the query or body and answer the shared envelope; writes are
  audited too. Guarded writes refuse with `refuse(status, text, reason)` (`write-result.ts`): the
  API answers `reason`, so renaming one breaks callers, and only `pageText` adds "Refresh the page."
  Write bodies (`api/schemas/writes.ts`) hand over to the form schemas, so a value's rules live
  there. A key acts as its owner: pass its `userId` to every query, and answer 404 for another
  user's id. Scopes are in `src/lib/api-scopes.ts`. Banning or demoting an admin disables their
  keys.

---

## Local setup

```bash
cp .env.example .env            # fill in the values
pnpm db:migrate                 # creates the SQLite file at DATABASE_URL
pnpm dev                        # http://localhost:5173 (BETTER_AUTH_BASE_URL must match the port)
```

Public sign-up is off. Add the first user from another app's flow or by seeding the DB, and put
their email in `ALLOWED_EMAILS`.

---

## Production

Fly app `sheppakai-invest` (`fly.toml`, region `iad`, volume `sheppakai_invest_data` at `/data`, DB
`/data/sheppakaiinvest.db`), deployed by the root `fly-deploy.yml` and backed up by
`backup-database.yml` (`app=invest`). Secrets live in Fly and in the GitHub `invest` environment.
Where they came from:

- **Fly:** `DATABASE_URL`, `BETTER_AUTH_BASE_URL`, `ALLOWED_EMAILS`, `ADMIN_USER_IDS` (your budget
  user id, reused), `AUTH_ALERTS_URL` (the ntfy topic all apps share), `EODHD_API_KEY`,
  `ALPHA_VANTAGE_API_KEY`, a Brevo key of Invest's own plus `BREVO_FROM_ADDRESS`, and generated
  `BETTER_AUTH_SECRET`, `CRON_SECRET` and an Invest-only VAPID pair.
- **GitHub `invest` environment:** `FLY_API_TOKEN` (Fly deploy token), `APP_URL`, `CRON_SECRET`
  (same as Fly's), `BACKUP_ENCRYPTION_PASSPHRASE` (also in the local `.env` for the
  `restore-db-backup` skill) and `SENTRY_AUTH_TOKEN`.
- The first user was copied from budget's prod DB (same email and password hash; no passkeys).

---

## Commands

```bash
pnpm dev
pnpm check:all           # fmt + lint + test — run before calling a change done
pnpm test                # Vitest, single run
pnpm check:redirect-throws
pnpm db:generate         # drizzle-kit generate (new migration)
pnpm db:migrate
pnpm db:studio
```

---

## Shared toolkit

Repo-wide conventions, the shared `.claude/` skills and agents, and `packages/shared` are described
in the repo-root `CLAUDE.md`.
