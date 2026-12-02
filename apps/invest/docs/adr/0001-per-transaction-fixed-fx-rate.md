# Each transaction carries its own fixed FX rate

Every Transaction stores its amount in the security's native currency together with its own FX rate
to the reporting currency (CAD), fixed at the transaction date and never revalued. A holding's CAD
Cost is the sum of each transaction's amount × its own rate, so CAD Total return includes the
currency gain or loss that actually happened. The rate is pre-filled from stored USD/CAD history on
or before the transaction date, and can be overridden with the broker's actual rate, which may
include a conversion fee.

## Considered Options

- **Convert cost at today's rate.** Simpler, and needs no rate on the transaction, but CAD return
  would equal native return and hide currency effects. Rejected because it misstates what the money
  actually did.
- **Always look up the rate from provider history, never store it.** Rejected because the broker's
  rate differs from the market close (spread, fees), and provider history can be revised or swapped
  when the Market data provider changes. A stored rate keeps past Cost stable.
- **Convert at roll-up using the account's base currency.** Rejected because a CAD account can hold
  USD securities. The account's base currency plays no part in the maths.

## Consequences

- Changing this later would mean backfilling a rate for every existing transaction, which is why it
  is recorded here.
- A foreign holding shows two Total returns: native (price only) and CAD (price plus currency
  effect). There is no separate currency-gain figure in v1.
- USD Dividends use their payment-date rate. A sell uses its own rate for proceeds, measured against
  the CAD Cost of the shares sold.
- USD/CAD history must go back far enough to pre-fill rates on the oldest transactions entered.

Decided in the wayfinder ticket "FX conversion for cost basis and total return"
(glennsyang/sheppakai-apps#448).
