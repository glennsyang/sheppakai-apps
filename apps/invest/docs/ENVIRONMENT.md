# Invest — Environment Variables

Shared variables (`DATABASE_URL`, `BETTER_AUTH_*`, `BREVO_*`, `ADMIN_USER_IDS`, `ALLOWED_EMAILS`,
`AUTH_ALERTS_URL`, `NODE_ENV`, `LOG_LEVEL`, `APP_TIME_ZONE`) are described in the repo-root
[docs/ENVIRONMENT.md](../../../docs/ENVIRONMENT.md). Local values go in `apps/invest/.env` (copy
`.env.example`).

## Invest-only variables

Declared in `src/env.ts` with `defineEnvVars` (the shared set from `@sheppakai/shared/env`, plus
`CRON_SECRET`):

| Variable                       | Default                         | Notes                                              |
| ------------------------------ | ------------------------------- | -------------------------------------------------- |
| `MARKET_DATA_PROVIDER`         | `fake`                          | `fake` (canned data) or `eodhd` (prod, `fly.toml`) |
| `EODHD_API_KEY`                | unset                           | Required only when the provider is `eodhd`         |
| `INVEST_ALERTS_URL`            | `https://invest-alerts.invalid` | ntfy topic for price Alerts; `.invalid` = off      |
| `MARKET_DATA_DAILY_CALL_LIMIT` | `20`                            | Provider calls per day (EODHD free plan)           |
| `MAX_TRACKED_SECURITIES`       | `6`                             | Most Tracked securities at once                    |
| `SENTRY_DSN`                   | `sheppakai-invest` project DSN  | Public. Sentry is off in dev                       |

Each SvelteKit env validator sees only its own value, so the cross-variable rule (`eodhd` needs a
key) lives in `resolveMarketDataConfig` (`src/lib/server/market-data/config.ts`) and runs from the
`init` hook in `src/hooks.server.ts`: a bad combination stops the server starting.
