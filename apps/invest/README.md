# Sheppakai Invest

Sheppakai Invest is a full-stack personal investment tracker for one user: stocks and ETFs on the
TSX and US markets, held across several accounts and valued in CAD. It works from daily closing
prices, so it shows how a portfolio is doing without being a trading app.

## Features

- **Portfolio dashboard** — Value, today's change, total return, holdings by account, and a value
  chart
- **Transactions** — Buys, sells, dividends, deposits and withdrawals, entered by hand. Holdings and
  cash are always derived from them
- **Brokerage import** — Preview and import a Wealthsimple activity export
- **Cash** — Cash per account from a starting balance, and how many shares it could buy
- **Daily update** — Closing prices, USD/CAD and stock splits, fetched once a day from EODHD with
  Alpha Vantage as the fallback
- **Watchlist and price alerts** — Alerts are checked at each daily update and sent by email and
  push
- **AI analysis** — Claude researches a watchlist entry on request, within a daily limit
- **Authentication** — Invite-only (admin-created accounts, `ALLOWED_EMAILS` allowlist), with a
  password or passkey
- **Admin** — Users, API keys, API logs, and app settings such as providers, limits and the update
  time
- **External API** — Scoped, revocable API keys (see [API.md](./docs/API.md))
- **PWA and dark mode** — Installable as a standalone app (online only: no offline caching)

## Tech Stack

| Layer          | Technology              |
| -------------- | ----------------------- |
| Framework      | SvelteKit 3 / Svelte 5  |
| Styling        | Tailwind CSS 4          |
| UI Components  | bits-ui / shadcn-svelte |
| Forms          | Superforms + Zod        |
| Database       | SQLite via Drizzle ORM  |
| Money          | big.js (exact decimals) |
| Authentication | Better Auth             |
| Market data    | EODHD, Alpha Vantage    |
| AI             | Claude with web search  |
| Email          | Brevo                   |
| Push           | Web Push (VAPID)        |
| Charts         | Layerchart (D3-based)   |
| Monitoring     | Sentry                  |
| Testing        | Vitest                  |
| Linting        | Oxlint + Oxfmt          |

## Running Locally

### Prerequisites

- **Node.js 22.23.4** (pinned in the root `.node-version`)
- **pnpm 12** (`corepack enable` picks the pinned version)

### Installation

1. **Install dependencies** (from the repo root)

   ```bash
   pnpm install
   ```

2. **Create your env file** (from `apps/invest`), then fill in the values

   ```bash
   cp .env.example .env
   ```

   Market data and AI analysis default to `fake`, which serves canned data with no network calls or
   provider keys.

3. **Run database migrations**

   ```bash
   pnpm db:migrate
   ```

4. **Start the dev server**

   ```bash
   pnpm dev
   ```

   From the repo root, `pnpm --filter invest dev` does the same.

5. **Open http://localhost:5173**

### Common Scripts

Run these from `apps/invest`:

```bash
pnpm fmt              # Format code with Oxfmt
pnpm lint             # Run Oxlint and static analysis checks
pnpm check            # Type check (TypeScript + Svelte)
pnpm test             # Run unit tests
pnpm check:all        # Format, lint, and test in one pass
pnpm db:generate      # Generate a migration from schema changes
pnpm db:migrate       # Run database migrations
pnpm db:studio        # Open Drizzle Studio (database browser)
```

## Additional Documentation

- [API.md](./docs/API.md) for the external `/api/v1` JSON API
- [ENVIRONMENT.md](./docs/ENVIRONMENT.md) for every environment variable the app uses
- [GLOSSARY.md](./GLOSSARY.md) for the domain terms, and [docs/adr/](./docs/adr/) for design
  decisions
- Repo-wide docs in [`docs/`](../../docs/) at the repo root: backup and restore, CSP, Sentry, error
  handling, API conventions and shared environment variables
