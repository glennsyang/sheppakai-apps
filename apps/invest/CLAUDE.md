# Sheppakai Invest — Claude Code Guide

A personal investment tracker for one user: stocks and ETFs on the TSX and US markets across several
accounts, valued in CAD. Transactions (buy / sell / dividend) are entered by hand and Holdings are
always derived from them. A once-a-day Daily update pulls closes, USD/CAD and splits from a Market
data provider into local tables. v1 spec: GitHub issue #459.

Read `GLOSSARY.md` before naming anything, and the ADRs in `docs/adr/` before touching FX or
Security identity:

- `docs/adr/0001-per-transaction-fixed-fx-rate.md`
- `docs/adr/0002-security-identity-ticker-and-market.md`

---

## Tech Stack

Same stack as `apps/budget`; this app started as a copy of budget's auth and admin scaffolding.

| Concern    | Choice                                                                |
| ---------- | --------------------------------------------------------------------- |
| Framework  | SvelteKit + TypeScript                                                |
| Database   | SQLite via Drizzle ORM (`better-sqlite3`), **snake_case** columns     |
| Auth       | better-auth v1 + `admin` + passkeys, via `createAppAuth`. No API keys |
| UI         | shadcn-svelte (bits-ui) + Tailwind CSS v4                             |
| Data table | `@tanstack/svelte-table`                                              |
| Forms      | sveltekit-superforms v3 + Zod v4                                      |
| Errors     | Sentry (`@sentry/sveltekit`), off until `SENTRY_DSN` is set           |
| Testing    | Vitest v5, colocated `*.test.ts`; DB tests use `test-db.ts`           |
| Linting    | oxlint + oxfmt, `fallow dead-code`                                    |

---

## Non-Negotiable Conventions

- **Never use `console.log`** — import `logger` from `#lib/server/logger.js`.
- Env comes from **`$app/env/private`** / **`$app/env/public`**, and `building`/`dev` from
  **`$app/env`** (SvelteKit 3). Don't "fix" them to `$env/*` or `$app/environment`.
- Imports use `#lib/...` (package.json `imports`), not `$lib`.
- Re-throw SvelteKit redirects in auth/action catch blocks: `if (isRedirect(err)) throw err`.
- Load and action error handling follows `docs/ERROR_HANDLING_POLICY.md` at the repo root.
- Single user: no `/api/v1` and no API-key plugin. EODHD's personal licence allows one viewer.
- Pages never call the Market data provider, except Security search.

---

## Environment

Declared in `src/env.ts` with `defineEnvVars` (the shared set from `@sheppakai/shared/env`, plus
`CRON_SECRET`):

| Variable                       | Default                         | Notes                                         |
| ------------------------------ | ------------------------------- | --------------------------------------------- |
| `MARKET_DATA_PROVIDER`         | `fake`                          | `fake` (canned data, no network) or `eodhd`   |
| `EODHD_API_KEY`                | unset                           | Required only when the provider is `eodhd`    |
| `INVEST_ALERTS_URL`            | `https://invest-alerts.invalid` | ntfy topic for price Alerts; `.invalid` = off |
| `MARKET_DATA_DAILY_CALL_LIMIT` | `20`                            | Provider calls per day (EODHD free plan)      |
| `MAX_TRACKED_SECURITIES`       | `6`                             | Most Tracked securities at once               |
| `SENTRY_DSN`                   | unset                           | Public. Sentry is off without it              |

Each SvelteKit env validator sees only its own value, so the cross-variable rule (`eodhd` needs a
key) lives in `resolveMarketDataConfig` (`src/lib/server/market-data/config.ts`) and runs from the
`init` hook in `src/hooks.server.ts`: a bad combination stops the server starting.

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
