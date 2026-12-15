# Invest — Environment Variables

Shared variables (`DATABASE_URL`, `BETTER_AUTH_*`, `BREVO_*`, `ADMIN_USER_IDS`, `ALLOWED_EMAILS`,
`AUTH_ALERTS_URL`, `NODE_ENV`, `LOG_LEVEL`, `APP_TIME_ZONE`) are described in the repo-root
[docs/ENVIRONMENT.md](../../../docs/ENVIRONMENT.md). Local values go in `apps/invest/.env` (copy
`.env.example`).

## Invest-only variables

Declared in `src/env.ts` with `defineEnvVars` (the shared set from `@sheppakai/shared/env`, plus
`CRON_SECRET`):

| Variable                         | Default                        | Notes                                            |
| -------------------------------- | ------------------------------ | ------------------------------------------------ |
| `MARKET_DATA_PROVIDERS`          | `fake`                         | Providers in the order to try them (see below)   |
| `EODHD_API_KEY`                  | unset                          | Required only when `eodhd` is enabled            |
| `ALPHA_VANTAGE_API_KEY`          | unset                          | Required only when `alphavantage` is enabled     |
| `VAPID_PUBLIC_KEY`               | unset                          | Web Push public key, sent to Profile (see below) |
| `VAPID_PRIVATE_KEY`              | unset                          | Web Push private key for `VAPID_PUBLIC_KEY`      |
| `EODHD_DAILY_CALL_LIMIT`         | `20`                           | EODHD calls per UTC day (free plan)              |
| `ALPHA_VANTAGE_DAILY_CALL_LIMIT` | `25`                           | Alpha Vantage calls per UTC day (free plan)      |
| `MAX_TRACKED_SECURITIES`         | `15`                           | Most Tracked securities at once                  |
| `SENTRY_DSN`                     | `sheppakai-invest` project DSN | Public. Sentry is off in dev                     |

Push Notifications (Profile → Notifications, Fired Alerts) are off, and Profile hides the section,
until both VAPID keys are set (Fly secrets). Use a pair of Invest's own:
`pnpm dlx web-push generate-vapid-keys`. The contact sent to push services is `BREVO_FROM_ADDRESS`.
Rotating the pair drops every device: users turn notifications on again.

`MARKET_DATA_PROVIDERS` is a comma-separated list of enabled Market data providers, each once:
`fake` (canned data, no network), `eodhd` and `alphavantage`. Prod sets `eodhd,alphavantage` in
`fly.toml`. Search, closes and USD/CAD try them in the order listed; splits and a Backfill ask only
the first. Each provider has its own daily call limit (`EODHD_DAILY_CALL_LIMIT`,
`ALPHA_VANTAGE_DAILY_CALL_LIMIT`; the fake is fixed at 20, like EODHD's free plan). `alphavantage`
may not be first: its free plan serves only the last 100 trading days (no Backfill) and no TSX
splits.

Each SvelteKit env validator sees only its own value, so the cross-variable rules (each enabled real
provider needs its API key; `alphavantage` is never first) live in `resolveMarketDataConfig`
(`src/lib/server/market-data/config.ts`) and runs from the `init` hook in `src/hooks.server.ts`: a
bad combination stops the server starting.
