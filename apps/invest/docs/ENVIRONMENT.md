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
| `AI_ANALYSIS_PROVIDER`           | `fake`                         | `off`, `fake` or `claude` (see below)            |
| `ANTHROPIC_API_KEY`              | unset                          | Required only when the provider is `claude`      |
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

`MARKET_DATA_PROVIDERS`, `EODHD_DAILY_CALL_LIMIT`, `ALPHA_VANTAGE_DAILY_CALL_LIMIT`,
`MAX_TRACKED_SECURITIES` and `AI_ANALYSIS_PROVIDER` are only the defaults for the matching **App
settings** (Admin → Settings, the `app_settings` table). A value saved there overrides the env one,
without a restart; "Use default" saves null, which puts the env value (else the default above) back
in effect. The Daily update time is an App setting with no env variable: "Use default" there means 8
pm `APP_TIME_ZONE`. When the saved providers break a rule (a saved provider whose API key has since
been unset) or the settings can't be read, the app logs an error (Sentry) and uses the env providers
and limits until that is fixed, on Admin → Settings or by restoring the secret.

`AI_ANALYSIS_PROVIDER` is `fake` (a canned AI analysis, no network), `claude` or `off`, which hides
Analyze on the Watchlist tab and refuses to run one. `claude` is a paid Claude call with web search
that takes 30–90 seconds; it sends Anthropic the Watchlist entry with its note, every Holding's CAD
value, the quantity and average cost of this Security's own, and total Cash. With `claude` and no
`ANTHROPIC_API_KEY`, the feature acts as `off` and logs an error (Sentry); Admin → Settings refuses
to save `claude` until the key is set. It also acts as `off` when the App settings can't be read.
Prod sets `off` in `fly.toml`, so canned answers never show there unless an admin saves `fake`.

Each SvelteKit env validator sees only its own value, so the provider rules (at least one enabled;
each enabled real provider needs its API key; `alphavantage` is never first), checked against the
effective App settings, live in `resolveMarketDataConfig` (`src/lib/server/market-data/config.ts`)
and runs from the `init` hook in `src/hooks.server.ts`: a bad env combination stops the server
starting.
