# A Security is identified by ticker and Market, not MIC or ISIN

Each Security has an internal id with a natural key of `{ticker, market}`, where Market is our own
short list (`TSX`, `US` in v1). Each Market Data Provider adapter derives its own symbol from that
key (`SHOP` + `TSX` → `SHOP.TO` on EODHD), and there is no stored per-provider mapping table.
Switching providers means writing a new adapter, not migrating data.

## Considered Options

- **`{ticker, ISO 10383 MIC}`** (recommended by the provider research). Rejected because EODHD's
  search reports only `US` for NYSE, NASDAQ and Arca listings, so the MIC of a US listing can't be
  known from the provider we use.
- **ISIN.** Rejected as the key because interlisted shares (SHOP on TSX and NYSE) share one ISIN but
  trade in different currencies. It is still stored as an attribute.
- **Stored provider-symbol mapping table.** Rejected for v1 because every listed security follows
  the adapter's derivation rule. A per-provider override column can be added if a real symbol breaks
  that rule.

## Consequences

- Adding a market (TSX Venture, Cboe Canada) means a new Market value plus adapter suffix rules.
- A provider whose symbols need the specific US exchange would have to resolve it inside its
  adapter, for example through its own search.

Decided in the wayfinder ticket "Market data provider seam and security identity"
(glennsyang/sheppakai-apps#451).
