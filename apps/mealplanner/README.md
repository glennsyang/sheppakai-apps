# Meal Planner

A dinner-focused meal planning app. Add your pantry ingredients, get AI-generated recipe
suggestions, and slot meals into a Monday–Sunday weekly planner.

---

## Features

- **AI dinner suggestions** — Practical dinners with full recipes, based on what's in your pantry
  and what you've cooked and rated. Gemini answers first, Claude is the fallback
- **Recipe variations** — Generate alternative versions of any dish
- **Recipe library** — Search, edit, rate and log cooked recipes; import one from a URL or a photo
- **Pantry** — Track ingredients with optional quantities and units
- **Weekly planner** — One dinner per day, Monday to Sunday
- **Shopping list** — Built from the week's plan minus the pantry; ticking an item restocks it
- **Shared household** — Both users see and edit the same pantry, recipes, plan and list
- **Invite-only sign-in** — Email and password or passkey, with an email allowlist and rate limiting
- **External API** — Scoped API keys for driving the app from outside (see [API.md](docs/API.md))
- **PWA and dark mode** — Installable on a phone; follows the system theme until you pick one

---

## Tech Stack

Versions are pinned in the `catalog:` section of the root `pnpm-workspace.yaml`.

| Concern        | Choice                                                                           |
| -------------- | -------------------------------------------------------------------------------- |
| Framework      | SvelteKit 3, Svelte 5 (runes only), TypeScript (strict)                          |
| Database       | SQLite via Drizzle ORM (better-sqlite3)                                          |
| Auth           | better-auth v1 (email + password, passkeys)                                      |
| AI             | Gemini and Claude over plain `fetch`; model ids in `src/lib/server/ai/models.ts` |
| UI             | shadcn-svelte (bits-ui) + Tailwind CSS v4                                        |
| Animations     | Svelte 5 transitions + `@formkit/auto-animate`                                   |
| Forms          | sveltekit-superforms v3 + Zod v4                                                 |
| Error tracking | Sentry                                                                           |
| Testing        | Vitest                                                                           |
| Linting        | oxlint, oxfmt, `fallow dead-code`                                                |
| Deployment     | fly.io (Node 22, SQLite on persistent volume)                                    |

---

## Getting Started

### Prerequisites

- Node.js **22.24.0** (pinned in the root `.node-version`)
- pnpm 12 (`corepack enable` picks the version pinned in the root `package.json`)

### Install

```bash
pnpm install
```

### Environment variables

```bash
cp .env.example .env
# then fill in the values
```

See [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) for the full reference — every variable the app
uses, which are required, their defaults, and where each is consumed.

### Database setup

```bash
pnpm db:migrate   # Create ./data/db.sqlite and apply committed migrations
```

### Dev server

```bash
pnpm dev
```

App runs at `http://localhost:5173`.

---

## Common Commands

```bash
pnpm dev            # Dev server
pnpm build          # Production build
pnpm preview        # Preview production build
pnpm test           # Run all Vitest tests
pnpm test:coverage  # Tests with v8 coverage report
pnpm check          # svelte-check (TypeScript + Svelte)
pnpm lint           # oxlint + fallow dead-code + fallow architecture
pnpm fmt            # oxfmt (format)
pnpm db:generate    # Generate a migration from schema changes
pnpm db:migrate     # Apply committed migrations to SQLite
pnpm db:studio      # Drizzle visual browser
```

---

## Project Structure

```
src/
├── hooks.server.ts      # Sentry, session, auth gate, security headers (shared createServerHandle)
├── env.ts               # Every environment variable, validated
├── app.css, app.html    # Tailwind v4 and theme; pre-paint dark-mode script
├── lib/
│   ├── schemas/         # Zod v4 schemas, one file per domain
│   ├── components/      # Svelte 5 components (ui/ is shadcn-svelte)
│   └── server/
│       ├── db/          # Drizzle schema, client, migrations
│       ├── ai/          # AI endpoint wrapper, model ids, prompt safety
│       ├── suggestions/ # suggest(): pantry Suggestions and Variations
│       ├── recipe-import/ # Import from a URL or a photo
│       ├── services/    # pantry, recipes, recipe cooks, meal plan, shopping list
│       └── api/         # /api/v1 keys, audit log and request schemas
├── routes/
│   ├── (auth)/          # sign-in, sign-out, password reset, email verification
│   ├── (app)/           # Tonight, planner, shopping, suggest, recipes, pantry, profile, admin
│   └── api/             # auth, healthz, suggest and variations (POST), v1
├── service-worker/      # PWA wake screen; no offline cache
└── tests/               # Vitest suites
```

[`CLAUDE.md`](CLAUDE.md) describes the modules in more detail.

---

## Database Schema

| Table                 | Purpose                                           |
| --------------------- | ------------------------------------------------- |
| `user`                | User accounts (better-auth)                       |
| `session`             | Active sessions (better-auth)                     |
| `account`             | Password credentials (better-auth)                |
| `verification`        | Email verification and reset tokens (better-auth) |
| `rate_limit`          | Auth rate-limit counters (better-auth)            |
| `passkey`             | Registered passkeys (better-auth)                 |
| `apikey`              | External API keys, hashed (better-auth)           |
| `api_audit_log`       | External API writes                               |
| `pantry_items`        | The household's pantry                            |
| `recipes`             | Saved recipes (AI-generated, imported or custom)  |
| `recipe_cooks`        | When each recipe was cooked                       |
| `meal_plans`          | Weekly meal plans, shared by the household        |
| `meal_plan_entries`   | Recipe-to-day assignments within a plan           |
| `shopping_list_items` | The week's shopping list                          |

App tables use UUID text primary keys and `created_at` / `updated_at` audit columns.

---

## Deployment (fly.io)

```bash
# Set secrets
fly secrets set \
  BETTER_AUTH_SECRET=... \
  BETTER_AUTH_BASE_URL=https://sheppakai-mealplanner.fly.dev \
  ANTHROPIC_API_KEY=... \
  GEMINI_API_KEY=... \
  BREVO_API_KEY=... \
  BREVO_FROM_ADDRESS=... \
  ADMIN_USER_IDS=... \
  ALLOWED_EMAILS=... \
  DATABASE_URL=...
```

`.github/workflows/fly-deploy.yml` builds the root `Dockerfile` and deploys when the app's code
changes on `main`.

`NODE_ENV` is set in the repo-root `Dockerfile`. See [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md)
for the full variable reference, including build-time and CI-only vars.

SQLite is stored on a persistent volume mounted at `/data/db.sqlite`. Migrations run automatically
on boot — the repo-root `scripts/start.sh` applies any committed, unapplied migrations via
`scripts/migrate.js` before the server starts.

---

## Known Quirks

1. **Superforms + Zod v4 email inputs** — Never spread `{...$constraints}` on `type="email"` inputs.
   Zod v4's email regex is incompatible with the browser's HTML `pattern` attribute `v` flag.

2. **`currentWeek()`** (`src/lib/server/week.ts`) — Uses local date components instead of
   `.toISOString()` to avoid UTC offset shifting the date across midnight.

3. **Auth redirects** — `auth.api.signInEmail` / `signUpEmail` may internally throw SvelteKit
   redirects. Always `if (isRedirect(err)) throw err` inside auth catch blocks.

4. **Secure cookies** — `useSecureCookies: true` is set. Cookies require HTTPS in production.
   better-auth auto-allows non-secure cookies on `localhost` in dev.
