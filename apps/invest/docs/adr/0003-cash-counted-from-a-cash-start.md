# Cash is counted from a per-Account cash start

v1 had no cash at all. v2 adds Cash to each Account, in its base currency, derived like Holdings
rather than typed as a balance: from a **cash start** (a date and opening amount the user enters),
plus Deposits, Sells and Dividends, minus Withdrawals and Buys, each dated on or after it. Anything
dated before the cash start never moves cash, so years of Buys entered without the Deposits that
paid for them don't push the balance negative.

## Considered Options

- **A typed balance the user edits.** Simplest, but it goes stale after every Buy and every
  reinvested Dividend, and the user would have to keep it in step with the brokerage by hand.
  Rejected.
- **A full cash ledger from the first Transaction.** Rejected because the user's history has Buys
  but no Deposits (brokerage exports and v1 entries don't include them), so cash would start deeply
  negative and need invented Deposits to fix.

## Consequences

- Cash can go below zero (a Buy recorded before its Deposit, rounding on reinvested Dividends). It
  is shown in red, never refused: the brokerage is the truth, the app's record is what's behind.
- A **Cash correction** sets cash to the brokerage's figure by recording the difference, without
  rewriting history.
- Moving the cash start later drops earlier movements from the count; moving it earlier pulls in
  Buys with no Deposit. Either is a deliberate user action.
- A Buy of a USD Security from a CAD Account reduces cash by the CAD amount at the Buy's own FX rate
  (ADR 0001).

Decided while grilling invest v2 (2026-12-14).
