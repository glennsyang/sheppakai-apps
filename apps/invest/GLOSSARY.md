# Invest

Personal investment tracking: what securities are held across accounts, what they're worth in the
reporting currency, how they've performed, and which securities are being watched before buying.
Daily-close data, not a trading terminal.

## Language

### Holdings

**Account**: A named container for investments with a type (e.g. TFSA, RRSP, non-registered, US
brokerage) and a base currency. _Avoid_: Portfolio (when meaning one account), wallet

**Portfolio**: Everything the user holds across all accounts, rolled up in the reporting currency.
_Avoid_: Account

**Security**: A tradable instrument (stock or ETF) as listed on one market, identified by its ticker
and market, independently of any data provider's symbol format. The same company listed on two
markets is two securities. _Avoid_: Stock (when ETFs are included), ticker, symbol (as the identity)

**Market**: The exchange group a security is listed on: TSX or US. Fixes the security's native
currency. _Avoid_: Exchange (when meaning NYSE vs NASDAQ), MIC, venue

**Transaction**: A dated event in an account that changes a holding, records income or moves cash: a
buy, a sell, a dividend, a deposit, a withdrawal or a cash correction. There is no transfer between
accounts. _Avoid_: Trade, order

**Buy** / **Sell**: A transaction that adds or removes a quantity (fractions allowed) of a security
at a price per share, less or plus any commission. A sell can never take a holding below zero.
_Avoid_: Purchase, sale, short

**Commission**: The broker's fee on a buy or sell, in the native currency; part of the cost of a
buy, deducted from the proceeds of a sell. _Avoid_: Fee (unqualified), brokerage

**Withholding tax**: Tax deducted at source from a dividend, recorded for information alongside it;
not counted in total return. _Avoid_: Foreign tax credit

**Holding**: The current position in one security within one account, derived from its transactions;
never entered directly. _Avoid_: Position (as a stored record), lot

**Split**: A change in a security's share count from an ex-date, by a ratio of new shares to old; a
**consolidation** is a split with fewer new shares than old. Belongs to the security, not to any
account or transaction: every holding in it multiplies its quantity by the ratio and divides its
average cost by it, leaving its cost unchanged. Transactions before the ex-date stay in the old
share count. Prices compared across the ex-date (closes, alert prices, target prices) are put in the
same share terms first. _Avoid_: Reverse split (say consolidation), stock dividend, corporate action

**Pending split**: A split reported by the market data provider with a ratio that isn't whole
numbers on both sides (often a spin-off in disguise); it has no effect until the user accepts it, or
is dismissed. _Avoid_: Unconfirmed split, spin-off

**Dividend**: A transaction recording cash actually received from a security, entered by hand or
brought in by a brokerage import, net of any withholding tax recorded alongside it. _Avoid_:
Distribution, income

### Money and performance

**Cash**: Money in an account, in its base currency, not yet invested. Counted from the account's
cash start: its opening amount, plus deposits, sells and dividends, minus withdrawals and buys, plus
or minus cash corrections, each dated on or after it. Shown below zero, never refused, when the
record has fallen behind the brokerage. _Avoid_: Balance (unqualified), buying power

**Cash start**: The date and opening amount from which an account's cash is counted; transactions
dated before it never move cash. _Avoid_: Opening balance

**Deposit** / **Withdrawal**: A transaction moving money into or out of an account's cash from
outside the portfolio. _Avoid_: Transfer, contribution

**Cash correction**: A transaction that sets an account's cash to the amount the brokerage shows,
recording the difference; earlier transactions are left as they are. _Avoid_: Adjustment

**What could I buy**: How many shares (fractional, 6 dp, rounded down) one chosen account's cash
buys of a security at its latest close, converted at the latest USD/CAD when their currencies
differ. Nothing when the security has no close or the account no cash above zero. _Avoid_: Buying
power, affordability

**Reporting currency**: The single currency (CAD) the portfolio is rolled up and reported in.
_Avoid_: Base currency (reserved for an account's own currency), home currency

**Native currency**: The currency a security is priced in on its exchange. _Avoid_: Trading
currency, local currency

**FX rate**: The number of reporting-currency units one unit of a native currency buys on a given
date; for a date with no published rate, the latest rate before it. Every transaction carries its
own FX rate, fixed when it happened, including any broker conversion fee. _Avoid_: Exchange rate
(when meaning a stored snapshot), conversion

**Cost**: What was paid for a holding, in its native currency and, separately, in the reporting
currency at each transaction's own FX rate; never revalued at today's rate. _Avoid_: Book value, ACB

**Average cost**: A holding's cost divided by its quantity, kept separately per account; a sell
removes the shares sold at this average, leaving the average unchanged. _Avoid_: ACB, FIFO, lot cost

**Realized gain**: A sell's proceeds (after commission) minus the average cost of the shares sold,
in the native currency and, separately, in the reporting currency at the sell's own FX rate.
_Avoid_: Capital gain, profit

**Total return**: Market value plus realized gains plus dividends, minus cost, divided by what every
buy cost (shares since sold included, so a sell doesn't change the base); not annualized. Shown
twice for a foreign holding: in its native currency (price only) and in the reporting currency
(price plus currency effect). _Avoid_: Performance, ROI, yield

**Daily change**: The difference in value between the latest close and the close before it, adjusted
for any split between them. _Avoid_: Day gain, today's P&L

### Watching

**Watchlist**: Securities the user is considering buying, each with an optional target price and
note. _Avoid_: Wishlist, tracker

**Alert**: A condition on a security (held, watched or neither) that its close is at or above, or at
or below, a price; checked at each daily update. Belongs to the security, not to a watchlist entry.
_Avoid_: Notification (the delivery, not the condition), trigger

**Target price**: The price a watchlist entry is waiting for, shown as the distance from the latest
close; not itself an alert. _Avoid_: Alert price, limit

**Armed** / **Fired**: An armed alert is still being checked. When its condition is met it fires
once, records the date and close, and stops being checked until the user re-arms it. _Avoid_: Active
/ triggered, enabled / disabled

**AI analysis**: Claude's dated, cited view on whether to buy one watchlist entry's security, made
when the user asks for it: a stance, a confidence, reasons for and against, a view on the target
price and the sources it drew on. Analysis, not advice. _Avoid_: Recommendation, buy check, insight

**Stance**: The verdict of an AI analysis: buy now, wait for target, pass, or needs more research.
_Avoid_: Rating, signal

### Data

**Market data provider**: An external source of closing prices, FX rates and splits (EODHD, Alpha
Vantage). Several can be used at once: each kind of data has its own order of providers to try, and
each provider has its own daily call allowance. Any one can be added or removed without changing the
domain. _Avoid_: API, feed, vendor

**Latest close**: The most recent stored closing price for a security, used for its value; shown
with its date when older than the most recent trading day for its market (the newest close stored
for any security on that market). A security with no close yet is awaiting price, never valued at
zero. _Avoid_: Current price, live price, quote

**Tracked security**: A security that is held, on the watchlist, or has an armed alert: the set the
daily update fetches prices for. Capped at a small number because the market data provider limits
calls per day. _Avoid_: Active security, followed security

**Daily update**: The once-a-day job, run every evening after the US close at the Daily update time
(an App setting), that fetches closing prices and FX rates (and, once a week, splits) for every
tracked security, catching up any days missed since the last stored close, then fires any alert
whose condition is met by any close stored since that alert was last checked. _Avoid_: Sync,
refresh, poll

**App settings**: Values an admin changes while the app runs that apply to every user: which market
data providers are used and in what order, each provider's daily call allowance, the Tracked
securities cap, the **AI analysis provider** (off, fake or Claude), and the **Daily update time** (a
whole hour in the app's time zone, no earlier than two hours after the US close). Lowering the cap
below the current count refuses new tracked securities but removes none. _Avoid_: Config, env
settings, preferences

**Brokerage import**: Bringing a brokerage's activity export into the user's transactions. Every row
is shown in a preview the user confirms first; rows already recorded are skipped, rows that look
like a recorded transaction (a **near match**: same account, security, type and amount, dated within
3 days) are possibly recorded and skipped unless the user keeps them, and rows that would break a
rule (below zero, the Tracked securities cap) are flagged with why. _Avoid_: Import (unqualified),
sync, upload

**Backfill**: Fetching all the price or FX history the provider offers for a series the first time
it is needed, so later updates only add new days. _Avoid_: Import, seed
