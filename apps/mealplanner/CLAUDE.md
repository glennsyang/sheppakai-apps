# Meal Planner — Claude Code Guide

A dinner-focused meal planner. Users enter pantry ingredients → Gemini suggests dinners with full
recipes → planned dinners go on the Monday–Sunday week plan.

---

## Tech Stack

| Concern    | Choice                                                            |
| ---------- | ----------------------------------------------------------------- |
| Framework  | SvelteKit + TypeScript (strict)                                   |
| Database   | SQLite via Drizzle ORM (better-sqlite3)                           |
| Auth       | better-auth v1 (email + password, passkeys) + API keys            |
| AI         | Gemini, with Claude as the fallback, over plain `fetch` (no SDKs) |
| UI         | shadcn-svelte (bits-ui) + Tailwind CSS v4                         |
| Animations | Svelte 5 transitions + `@formkit/auto-animate`                    |
| Forms      | sveltekit-superforms v3 + Zod v4                                  |
| Testing    | Vitest v5                                                         |
| Deployment | fly.io (Node 22, SQLite on persistent volume)                     |

---

## Product Data-Sharing Model (Critical Requirement)

- This app is intentionally a **shared-data** system for exactly **two users** — the same model used
  by the sibling `budget` app (see `apps/budget/CLAUDE.md`, "Product Data-Sharing Model").
- Both users are expected to see and edit the same household data: `pantry_items`, `recipes`,
  `recipe_cooks`, `meal_plans`, `meal_plan_entries` and `shopping_list_items` are shared, not
  per-user-private. There is one shared pantry and one shared weekly planner, not one per user.
- Do **not** treat cross-user visibility or editing of these tables as a tenant-isolation bug (IDOR)
  in this project unless this product requirement changes. A full-codebase security review
  (2026-08-27) initially flagged this as critical; both findings were closed as by-design once this
  was clarified.
- This does **not** extend to auth-only data. Session tokens, account credentials, and verification
  records must stay strictly per-user and never be exposed to another user or leaked to the client
  beyond what better-auth already scopes — that's a real security bug, not a data-sharing question.
- If this model ever changes (e.g. adding private per-user pantries or workspaces), reclassify
  cross-user access to the app tables above as a high-severity security issue and revisit every
  data-access check that currently relies on this decision.

---

## Non-Negotiable Conventions

### TypeScript

- **Strict mode everywhere.** Never use `any` — use proper types, generics, or `unknown`.
- **camelCase** for all TypeScript types, interfaces, and variable names.

### Svelte

- **Svelte 5 runes only**: `$state`, `$derived`, `$effect`, `$props`, `$bindable`.
- Never use `onMount` or manual `addEventListener`. Use event attributes, `<svelte:window>` /
  `<svelte:document>` or `{@attach}`. `$effect` is a last resort: see the root `CLAUDE.md`.
- Use `page` from `$app/state` (not `$app/stores`) for reactive page info.

### Logging

- **Never use `console.log`** anywhere. Always import and use `#lib/server/logger.js`.
- Logger levels: `debug | info | warn | error`.

### Database

- **snake_case** for all DB column names.
- Every table has `created_at` and `updated_at` audit columns.
- IDs are `crypto.randomUUID()` text strings — use `generateId()` from `#lib/server/db/utils.ts`.
- Set timestamps with `withTimestampsForCreate(now?)` / `withTimestampsForUpdate(now?)` from
  `#lib/server/db/utils.ts` (re-exported from `@sheppakai/shared/timestamps`; they return `Date`s
  for the `integer(..., { mode: 'timestamp' })` columns). When one write touches several rows (e.g.
  a meal plan and its entry), create one `const now = new Date()` and pass it to every call.

### Forms

- All form submissions use **sveltekit-superforms + Zod v4**.
- Import adapters as `zod4` / `zod4Client` from `sveltekit-superforms/adapters`.
- Never spread `{...$constraints}` on email inputs — Zod v4 generates a `pattern` regex the browser
  rejects. Instead apply individual attributes (`required`, `minlength`, etc.).

### Error handling

- Always re-throw SvelteKit redirects: `if (isRedirect(error)) throw error`.
- Follow `docs/ERROR_HANDLING_POLICY.md` at the repo root. Loads that query the DB return a
  `loadError` the page renders; actions answer with `invalidForm(form)`
  (`src/lib/server/actions/form-responses.ts`) or `message(form, …, { status })`, never a bare
  `fail(...)`.

---

## Project Structure

```
src/
├── hooks.server.ts              # Sentry + createServerHandle / createHandleError from @sheppakai/shared
├── app.css                      # Tailwind v4, tw-animate-css, fridge theme, world classes
├── app.html                     # Pre-paint dark-mode script, fonts
├── lib/
│   ├── types.ts                 # Shared TS interfaces (camelCase)
│   ├── passkey-client.ts        # Client-side passkey calls
│   ├── schemas/                 # Zod v4 schemas, one file per domain
│   ├── components/              # Svelte 5 UI components
│   └── server/
│       ├── logger.ts            # App-wide logger — use this, never console.log (server-only, keeps it out of client bundles)
│       ├── db/
│       │   ├── schema/index.ts  # All Drizzle tables (auth + app)
│       │   ├── index.ts         # Drizzle client (WAL mode enabled)
│       │   └── utils.ts         # generateId(), withTimestampsForCreate/Update()
│       ├── auth/
│       │   └── index.ts         # betterAuth instance
│       ├── api/                 # /api/v1 bindings: requireApiKey, audit log, handleApiWrite, request schemas
│       ├── ai/
│       │   ├── endpoint.ts      # createAiEndpoint() + sessionCaller / apiKeyCaller(scope)
│       │   ├── models.ts        # GEMINI_MODEL, CLAUDE_SUGGESTION_MODEL, CLAUDE_IMPORT_MODEL
│       │   └── promptSafety.ts  # sanitizePromptText() for user text sent to either model
│       ├── suggestions/         # suggest() — pantry Suggestions and Variations (see AI Integration)
│       │   ├── index.ts         # default suggest(), bound to Gemini + Claude via extractJson
│       │   ├── suggester.ts     # createSuggester({ models, now }): history → prompt → model → filter
│       │   ├── prompts.ts       # system prompts, user prompts, output schemas
│       │   └── history.ts       # Recently Cooked / Favorites / Disliked from the DB; repeat filter
│       ├── week.ts              # currentWeek(today?), resolveWeekStartDate(url) for ?week=
│       ├── recipe-import/       # URL + photo import: safe-fetch (SSRF guard), json-ld, html-text, ai-extract
│       └── services/
│           ├── pantry.ts
│           ├── mealPlan.ts      # Week Plan: planDinner() (one transaction), RecipeNotFoundError
│           ├── recipes.ts       # includes searchRecipes(), setRecipeRating()
│           ├── recipeCooks.ts   # the "cooked it" log
│           └── shoppingList.ts  # week's list: sync from plan − pantry, tick → restockPantry()
├── routes/
│   ├── (auth)/                  # Unauthenticated: sign-in, sign-out, password reset, email verification
│   ├── (app)/                   # Protected: gated in hooks.server.ts (protectedRoutes)
│   │   ├── pantry/
│   │   ├── suggest/
│   │   ├── planner/
│   │   ├── shopping/            # week's shopping list (src/lib/shopping.ts does the aggregation)
│   │   ├── recipes/             # library (search), new (manual + URL/photo import), [id] (view/edit/rate/log/plan)
│   │   ├── profile/
│   │   └── admin/               # Users, API keys, API logs
│   ├── api/auth/[...all]/       # better-auth request handler
│   ├── api/healthz/
│   ├── api/suggest/             # pantry Suggestions
│   ├── api/variations/          # Variations on a dish
│   └── api/v1/                  # External API (API keys + scopes), see docs/API.md
├── service-worker/              # Installable PWA: wake screen only, no offline cache or push
└── tests/                       # Vitest suites
    ├── api/                     # /api/v1 endpoints, API keys
    ├── lib/                     # server helpers, AI endpoint, prompt safety, email, …
    ├── suggestions/             # suggest() with in-memory SQLite and fake model adapters
    ├── routes/                  # load/action tests per route
    ├── schemas/                 # Zod schema tests
    └── services/                # service tests against SQLite
```

---

## Authentication

- **better-auth v1** with email+password, plus optional passkeys added from Profile (no OAuth). See
  `docs/AUTH_POLICY.md` at the repo root.
- **Public sign-up is disabled** (`emailAndPassword.disableSignUp: true`, no `/register` route) —
  the shared-data model depends on exactly two users. Sign-in is also gated to the exact
  `ALLOWED_EMAILS` list (`createAppAuth` in `@sheppakai/shared/auth-config`) — same as `budget` and
  `synapse`. New accounts: admin plugin's `createUser`, then add the email to `ALLOWED_EMAILS`.
- Minimum password length: **12 characters**.
- `src/hooks.server.ts` runs `createServerHandle` (`@sheppakai/shared/server-handle`) on every
  request: it populates `event.locals.user` / `event.locals.session` via `svelteKitHandler` and
  re-checks the allowlist.
- The auth gate is `protectedRoutes: ['/(app)']` on that `createServerHandle` call: no session
  redirects to `/sign-in`. `(app)/+layout.server.ts` redirects only as a backup. Auth route paths
  are centralised in `src/lib/auth-routes.ts` (`SIGN_IN_ROUTE`, etc.) — no inline route literals.
- **Sign-out** is a form POST to `/sign-out` (handled by `(auth)/sign-out/+page.server.ts`). The
  layout submits a hidden form via `requestSubmit()`.
- `auth.advanced.useSecureCookies` is `true` — cookies require HTTPS. In dev, ensure
  `http://localhost:5173` is in `trustedOrigins`.
- Rate limiting: 5 requests/minute/IP, `database` storage in production, `memory` in dev.
- Cookie prefix: `mealplanner_auth_`.

### Environment variables required

See [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) for the full reference (every variable, which are
required, defaults, and where each is consumed) — it's the canonical source, kept in sync with
`.env.example`. Don't duplicate the list here; update that doc instead.

---

## Database

- Drizzle ORM with `better-sqlite3`, WAL mode enabled.
- Schema file: `src/lib/server/db/schema/index.ts` — defines **both** better-auth tables and app
  tables.
- Better-auth tables: `user`, `session`, `account`, `verification`, `rate_limit`, `passkey`,
  `apikey` — defined with camelCase Drizzle field names mapping to snake_case DB columns.
- App tables: `pantry_items`, `recipes`, `recipe_cooks`, `meal_plans`, `meal_plan_entries`,
  `shopping_list_items`. `api_audit_log` records external API writes.
- Migrations output: `src/lib/server/db/migrations/`.

### Working with the DB

```bash
pnpm db:generate  # Generate a migration from schema changes
pnpm db:migrate   # Apply committed migrations (dev creates ./data/db.sqlite, prod runs on boot via start.sh)
pnpm db:studio    # Open Drizzle visual browser
```

---

## AI Integration

One module for every **Suggestion**: `suggest(request)` in `src/lib/server/suggestions/`, where
`request` is `{ kind: 'pantry', items }` or `{ kind: 'variation', of: recipeName }`. Counts (3–5 vs
2–3) and prompts are internal. Routes never load history or pick a provider themselves.

- **History** is loaded by the module (`history.ts`): **Recently Cooked** (cooked in the last 14
  days) and **Disliked** (1–2★) for both kinds, plus **Favorites** (4–5★, not cooked recently) for
  pantry Suggestions. Recently Cooked dishes are also filtered from the output; if that leaves
  nothing, the unfiltered list is returned.
- **Models**: both kinds go through `extractJson` (`@sheppakai/shared/ai-vision`, with its optional
  `system` field). **Gemini first** (`GEMINI_MODEL`), **Claude as the fallback**
  (`CLAUDE_SUGGESTION_MODEL`) on any Gemini failure: timeout, 429, 5xx, no text, malformed JSON, or
  zero suggestions passing `pickValidSuggestions`. `GEMINI_API_KEY` is required at startup, so
  Claude only ever answers as the fallback. There is no retry loop; the fallback replaces it.
- **Testing**: `createSuggester({ models, now })` takes fake model adapters; see
  `src/tests/suggestions/suggest.test.ts`.
- **Routes** are built with `createAiEndpoint({ caller, … })` (`ai/endpoint.ts`): rate limit (10/min
  per caller), JSON body validated with the route's Zod schema, shared 429 wording, `apiSuccess` /
  `apiError` responses. `caller` is `sessionCaller` (signed-in user; `POST /api/suggest`,
  `POST /api/variations`) or `apiKeyCaller(scope)` (`requireApiKey`, `handleApiWrite` audit,
  rate-limit key `apikey:<id>`; `POST /api/v1/suggestions`).
- User text goes through `sanitizePromptText()` (`ai/promptSafety.ts`) and is wrapped in delimiter
  tags the system prompts treat as data only.
- **Recipe import** (`src/lib/server/recipe-import/`, `/recipes/new`): a URL is fetched by
  `fetchRecipePage` (http/https on default ports, DNS-checked inside the socket lookup so private,
  loopback, link-local and metadata addresses are refused at every redirect hop, 10 s, 2 MB), then
  schema.org `Recipe` JSON-LD is used if present, else the page text goes to Gemini. A photo goes to
  Gemini through `extractJson` (`@sheppakai/shared/ai-vision`). If either Gemini call (photo or page
  text) fails for any reason (no text, e.g. `RECITATION` on cookbook pages; timeout; 429; 5xx;
  malformed JSON), the same request is retried on Claude (`CLAUDE_IMPORT_MODEL`). Both are held to
  `recipeImportResultSchema` and only fill the form; nothing saves until the user does. Rate limit
  20/hour/user.

---

## shadcn-svelte (bits-ui)

- Components live in `src/lib/components/ui/` (added with
  `pnpm dlx shadcn-svelte@latest add <name>`, config in `components.json`) and are owned code —
  restyle them freely. Currently: `alert`, `button`, `dialog`, `input`, `label`, `native-select`,
  `sheet`, `sonner`, `table`, `textarea`, plus the hand-written `data-table` and `spinner` (wraps
  `Icon`'s `loader`, same API as the other apps' shadcn Spinner).
- `cn()` and the prop helper types live in `src/lib/utils.ts`. Icons use the local `Icon.svelte`,
  not lucide.
- Theme: the `fridge` palette and shadcn semantic tokens (`--background`, `--primary`,
  `--destructive`, `--input`, …) are in `src/lib/styles/fridge-theme.css` (imported from `app.css`),
  mapped onto the world tokens (`--board`, `--ink`, `--marker-*`). World classes (`.board`, `.act`,
  `.tile`, `.index-card`, `.magnet`, `.marker`) live in `app.css`; see `DESIGN.md`.
- The type scale runs 6.7% above Tailwind's default (`--text-*` in `fridge-theme.css`), and
  `--default-border-width` is 1.5px.
- `app.css` defines `data-open` / `data-closed` custom variants mapped to bits-ui's `data-state`,
  which the shadcn templates rely on for enter/exit animations.

### Component conventions

- Buttons: `<Button>` — `default` (blue magnet, `.act`), `outline` (`.act-quiet`), `destructive`
  (red magnet), `secondary` (green), `tonal`, `tonal-destructive`, `link` (`.act-text`); sizes
  `default` / `sm` / `icon`. Pass `href` for a link button.
- Fields: `<Label>` wrapping `<Input>` / `<Textarea>` / `<NativeSelect>`; mark invalid fields with
  `aria-invalid`.
- Messages: `<Alert variant="destructive" | "success" | "warning">`; set `role` explicitly where it
  shouldn't be `alert`. Table row actions (Admin → Users) answer with a `svelte-sonner` toast
  instead, as in budget and synapse; the `<Toaster>` is mounted in `(app)/+layout.svelte`.
- Dialogs/drawers: use `Modal.svelte` (`variant="dialog" | "drawer"`) — it wraps `Dialog` / `Sheet`
  with the fridge look and focuses the panel on open.

---

## Tailwind CSS v4

- No `tailwind.config.js` — configured entirely in CSS via `@import` and `@theme`.
- Plugin: `@tailwindcss/vite` (add before `sveltekit()` in `vite.config.ts`).
- Custom animations defined in `app.css`: `animate-stick` (placement), `.writing-line` (loading),
  and the `.today-ring` draw.

---

## Forms Pattern

Every form follows this pattern:

**Schema** (`src/lib/schemas/<domain>.ts`):

```ts
import { z } from 'zod';
export const mySchema = z.object({ ... });
export type MySchema = typeof mySchema;
```

**Server** (`+page.server.ts`):

```ts
import { superValidate, message } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { isRedirect, redirect } from '@sveltejs/kit';
import { invalidForm } from '#lib/server/actions/form-responses.js';

// load
const form = await superValidate(zod4(mySchema));
return { form };

// action
const form = await superValidate(request, zod4(mySchema));
if (!form.valid) return invalidForm(form);
try { ... } catch (err) {
  if (isRedirect(err)) throw err;
  return message(form, { type: 'error', text: 'Error message' }, { status: 500 });
}
throw redirect(302, '/destination');
```

**Client** (`+page.svelte`):

```ts
// svelte-ignore state_referenced_locally — superForm is intentionally initialized once from props
const { form, errors, constraints, enhance, message, submitting } = superForm(data.form, {
	validators: zod4Client(mySchema)
});
```

**Email inputs** — do NOT spread `$constraints.email`. Apply individually:

```svelte
<input type="email" required={$constraints.email?.required} ... />
```

---

## Security

- Security headers are set by `createServerHandle` in `packages/shared/src/server-handle.ts` (shared
  by all four apps): `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and
  `Strict-Transport-Security` in production.
- **CSP is not set in `hooks.server.ts`.** It is nonce-based, configured by the `csp` option of
  `sveltekit()` in `vite.config.ts` — see `docs/CSP.md` at the repo root before changing it.

`hooks.server.ts` wires `Sentry.sentryHandle()` into the `handle` sequence and intentionally leaves
`handleError` unwrapped (the structured logger already forwards to Sentry) — see `docs/SENTRY.md` at
the repo root for the cross-app strategy.

---

## Shared Tooling & Review

Repo-wide conventions, the shared `.claude/` skills and agents, and `packages/shared` are described
in the repo-root `CLAUDE.md`.

---

## Common Commands

```bash
pnpm dev                    # Dev server — http://localhost:5173
pnpm build                  # Production build
pnpm preview                # Preview production build
pnpm test                   # Vitest, single run
pnpm test:unit              # Vitest, watch mode
pnpm test:coverage          # Vitest with v8 coverage
pnpm check                  # svelte-check (TypeScript + Svelte)
pnpm lint                   # oxlint + fallow dead-code
pnpm lint:fix               # oxlint --fix
pnpm check:redirect-throws  # redirect-throw static check (not part of lint)
pnpm check:all              # fmt + lint + test
pnpm db:generate            # drizzle-kit generate (write a migration from the schema)
pnpm db:migrate             # drizzle-kit migrate (apply committed migrations)
pnpm db:studio              # Drizzle visual browser
```

---

## Deployment (fly.io)

- Region: `iad` (Ashburn, Virginia)
- SQLite on persistent volume mounted at `/data`, file at `/data/db.sqlite`
- Node 22 slim image
- Set secrets before first deploy:
  ```bash
  fly secrets set BETTER_AUTH_SECRET=... ANTHROPIC_API_KEY=... GEMINI_API_KEY=... BETTER_AUTH_BASE_URL=https://sheppakai-mealplanner.fly.dev
  ```
  That is not the full list: set every "Fly secret" row marked required in `docs/ENVIRONMENT.md`.
- `.github/workflows/fly-deploy.yml` deploys when the app's code changes on `main`.
- The `trustedOrigins` in `auth/index.ts` is derived from `BETTER_AUTH_BASE_URL` — no manual update
  needed when the fly.io app URL changes.

---

## Known Quirks

1. **Superforms + Zod v4 email pattern** — Never spread `{...$constraints}` on `type="email"`
   inputs. Zod v4's email regex uses character classes incompatible with the browser's HTML
   `pattern` attribute `v` flag.

2. **`currentWeek()`** (`#lib/server/week.ts`) — Uses local date components (`.getFullYear()`,
   `.getMonth()`, `.getDate()`) instead of `.toISOString()` to avoid UTC offset shifting the date
   across midnight. Local means the process's time zone (UTC on Fly): this app does not read
   `APP_TIME_ZONE`. Every route gets the current week from here, never from `services/mealPlan.ts`.
   Route tests pin the clock with `vi.setSystemTime` rather than mocking it.

3. **Auth redirects** — `auth.api.signInEmail` / `signUpEmail` may internally throw SvelteKit
   redirects. Always `if (isRedirect(err)) throw err` inside auth catch blocks.

4. **`useSecureCookies: true`** — Auth cookies require HTTPS. On fly.io this is fine. In local dev,
   better-auth should auto-detect `localhost` and allow non-secure cookies.
