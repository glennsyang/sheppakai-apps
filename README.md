# sheppakai-apps

Four full-stack SvelteKit apps I built and run for my own household, kept in one pnpm monorepo.
They are private, live tools used every day, shared here as a portfolio.

## The apps

### Synapse: personal life management

One place to run a day. Tasks (kanban, with priorities and due dates), a journal, fitness tracking
(workouts, weight, meals, with AI calorie estimates from a photo), meditation routines, family worship
planning and visit tracking for keeping in touch with people. A daily agenda ties them together.
Email and push reminders bring you back, and an optional morning digest adds tonight's dinner from
Meal Planner and upcoming bills from Budget.

### Meal Planner: dinner planning for a two-person household

Enter what's in the pantry and get dinner suggestions with full recipes. Generate variations of a
dish, import recipes from a URL or a photo, then slot dinners into a shared Monday to Sunday planner
that builds the week's shopping list. Google Gemini answers first and Anthropic Claude is the
fallback, both with structured output.

### Budget: household finances and side-business bookkeeping

Expenses, monthly category budgets, recurring bills, income and savings goals, plus the records for a
small window-cleaning business: customers, jobs, and fuel and business receipts. It installs as a PWA
for quick logging on a phone, and a photo of a receipt fills in the expense form. Push notifications
warn when a budget is close to its limit or over it, and a weekly summary email supports review.

### Invest: personal investment tracking

Stocks and ETFs on the TSX and US markets across several accounts, valued in CAD. Holdings, cash,
returns and dividends are derived from transactions, entered by hand or imported from a brokerage
file. A once-a-day update pulls closing prices, exchange rates and splits, then sends price alerts by
email and push. On request, Claude researches a watchlist entry and writes an
analysis of it.

## Tech stack

| Concern       | Choice                                                        |
| ------------- | ------------------------------------------------------------- |
| Framework     | SvelteKit, Svelte 5 (runes), TypeScript (strict)              |
| UI            | Tailwind CSS v4, shadcn-svelte / bits-ui, LayerChart          |
| Forms         | sveltekit-superforms + Zod                                    |
| Data          | SQLite with Drizzle ORM (better-sqlite3)                      |
| Auth          | Better Auth (email + password, passkeys, invite-only)         |
| Email, push   | Brevo transactional email, Web Push                           |
| AI            | Google Gemini and Anthropic Claude over plain `fetch`         |
| Observability | Sentry, plus a shared structured JSON logger                  |
| Testing       | Vitest; Playwright in Synapse                                 |
| Tooling       | pnpm workspaces and catalogs, oxlint, oxfmt, fallow, lefthook |
| Hosting       | Fly.io, one app per project with SQLite on a volume           |

## Repository layout

```
apps/
  synapse/        Synapse
  mealplanner/    Meal Planner
  budget/         Budget
  invest/         Invest
packages/
  admin-ui/       @sheppakai/admin-ui: the Admin area shared by all four apps (header, tabs, Users, API keys and logs pages)
  logger/         @sheppakai/logger: structured JSON logging with PII redaction and Sentry forwarding
  shared/         @sheppakai/shared: auth, API keys and envelope, cron, email, Web Push, AI calls, Sentry config
scripts/          Migration, container start, redirect check and iOS splash-screen scripts
config/           Base oxlint, oxfmt and lint-staged config the apps extend
docs/             Repo-wide docs: auth policy, backup/restore, CSP, Sentry, error handling, API conventions, env vars, ADRs
```

App-specific docs (environment variables, external API endpoints) live in `apps/<app>/docs/`.

Dependencies shared by more than one app are pinned once in the `catalog:` section of
`pnpm-workspace.yaml`, so every app runs on the same SvelteKit, Svelte, Vite and TypeScript versions.

## Engineering highlights

- **Security by default:** invite-only sign-in with an email allowlist, passkeys, rate-limited auth forms,
  a strict Content Security Policy and security headers, and per-request IDs in every log line.
- **Privacy-aware logging:** the shared logger strips PII fields and redacts emails and tokens in
  production before anything reaches stdout or Sentry.
- **Path-filtered CI:** pull requests run format, lint, type check and tests only for the projects
  they touch. A change to a shared package re-checks every app that depends on it.
- **Independent deploys:** each app builds its own Docker image from the workspace root
  (a separate stage installs production dependencies from the lockfile) and ships to its own Fly.io app when its
  code changes on `main`.
- **Operations:** encrypted on-demand SQLite backups, scheduled jobs for digests and recurring
  resets, Semgrep static analysis and Dependabot updates.

## Running locally

Requires Node 22.24.0 (pinned in `.node-version`). pnpm is pinned through corepack.

```sh
corepack enable
pnpm install

cp apps/budget/.env.example apps/budget/.env   # then fill in values
pnpm --filter budget dev             # http://localhost:5173
```

| Task                  | Command                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------- |
| Check, lint, test all | `pnpm check`, `pnpm lint`, `pnpm test`                                                  |
| Only what changed     | `pnpm --filter "...[origin/main]" test`                                                 |
| Build an app image    | `docker build --build-arg APP=budget --build-arg NODE_VERSION="$(cat .node-version)" .` |

Workspace package names: `synapse`, `mealplanner`, `budget`, `invest`, `@sheppakai/logger`,
`@sheppakai/shared`.
