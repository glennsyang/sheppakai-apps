# sheppakai-apps — Claude Code Guide

pnpm monorepo with four SvelteKit (Svelte 5 runes) apps and three shared workspace packages. Each app has its own `CLAUDE.md` with app-specific guidance; this file holds what applies to all of them.

| Path               | What it is                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `apps/budget`      | Household budget and side-business bookkeeping                                                       |
| `apps/invest`      | Personal investment tracker (TSX/US holdings valued in CAD)                                          |
| `apps/mealplanner` | Pantry-driven dinner planning (Gemini + Claude suggestions)                                          |
| `apps/synapse`     | Personal life management (tasks, journal, fitness, meditation, family worship, visits)               |
| `packages/admin-ui` | The Admin area's header, tabs and pages, shared by all four apps (`@sheppakai/admin-ui/<mod>`)      |
| `packages/logger`  | Structured logger (`@sheppakai/logger`)                                                              |
| `packages/shared`  | Server/client modules shared by all four apps (`@sheppakai/shared/<mod>`)                            |
| `scripts/`         | Repo-level scripts (`check-redirect-throws.mjs`, `migrate.js`, `start.sh`, `generate-ios-splash.sh`, `fallow-annotations.jq`) |
| `config/`          | Base oxlint, oxfmt and lint-staged config that the apps extend                                       |
| `docs/`            | Cross-app policies: auth, API, CSP, Sentry, errors, env, backups                                     |

---

## Repo-wide conventions

- **pnpm, never npm.** Run a script in one app with `pnpm --filter <app> <script>` (or `pnpm <script>` from inside the app). From the root: `pnpm check`, `pnpm lint`, `pnpm fmt:check`, `pnpm test`, `pnpm build`.
- **Node 22.24.0** (pinned in `.node-version`).
- **Dependency versions come from the `catalog:`** in `pnpm-workspace.yaml`. Notable majors: sveltekit-superforms **v3**, Zod **v4**, Vitest **v5**, Tailwind CSS v4, better-auth v1.
- **Lint** (`pnpm lint` in each app and package) = oxlint + `fallow dead-code`. Format with oxfmt (`pnpm fmt`). `pnpm check:all` = fmt + lint + test.
- **Dead code**: one root `.fallowrc.json` covers every app and package. An app's or package's `pnpm check:dead-code` reports only its own findings; the root `pnpm check:dead-code` (its own CI job) reports all of them plus import cycles. Run the root one after removing an app's use of a `packages/` export.
- **Change audit**: `pnpm audit:changes` (root) reports the complexity, duplicated code and weakened tests or lint rules a branch adds compared with `origin/main`. CI runs it on every PR as warnings that never fail the check.
- **Code health**: `pnpm health` (root) lists the 15 riskiest functions over the complexity limits. It is a local report for choosing what to refactor or test next, not a check. To score one app with its real test coverage, run its `test:coverage` first (an old file matches few functions), then `pnpm health --workspace <app> --coverage apps/<app>/coverage/coverage-final.json`. Files outside its coverage `include`, such as `.svelte` files and routes, are still estimated.
- **Redirect throws**: `scripts/check-redirect-throws.mjs` (repo root) enforces `throw redirect(...)` in SvelteKit server files. It is **not** part of `lint`: run it with `pnpm check:redirect-throws` in an app; lint-staged also runs it on staged server files at commit time.
- **Git hooks** (lefthook): pre-commit runs lint-staged; pre-push runs Vitest for apps/packages changed since `origin/main`, plus Synapse's Playwright specs when `apps/synapse/**` changed.
- Never use `console.log` — use the app's logger (`#lib/server/logger`, backed by `@sheppakai/logger`).
- Always `if (isRedirect(err)) throw err` when catching around auth calls or anything that may redirect.
- Load and action error handling follows `docs/ERROR_HANDLING_POLICY.md`.
- **Comments explain why, not what.** Write one only for what the code can't say: a constraint, a
  gotcha, a non-obvious rule. No label comments (`<!-- Edit Dialog -->`, `// Fetch sessions`), no
  `@param` / `@returns` that repeat the signature, no commented-out code, no issue numbers or "the old
  version did X" history, and no lists of which apps use a shared module (they go stale). When you
  change a value or behaviour, update the comments that mention it.
- Don't hand-edit `src/lib/components/ui/` (shadcn-svelte CLI output) or `src/lib/server/db/migrations/` (drizzle-kit output).

### Prefer `packages/shared` over app-local copies

Before writing server code that every app needs, check `packages/shared/src/`. Shared modules include `admin-user-actions`, `profile-actions`, `api-key-admin`, `admin-form-action` (`createAdminFormAction`), `auth-route-actions`, `auth-config` (`createAppAuth`, which also enforces `ALLOWED_EMAILS`), `auth-guard`, `auth-form-handler`, `server-handle` (security headers), `cron`, `healthz`, `rate-limiter`, `timestamps`, `email`, `api-response`, `ai-vision` (`extractJson`, one structured Gemini or Claude call) and `ai-research` (Claude with web search). Web Push (ADR 0001) is shared too: `web-push` (`createPushSetup`, `createDrizzlePushSubscriptionStore`, the Push Sender), `push-actions` (Profile actions), `push-device` (the Profile section's device state and turn on / test / turn off flow, as a `.svelte.ts` class), `push-client`, `push-schemas` and `push-service-worker`. Apps import them as `@sheppakai/shared/<module>`; some apps bind them in a thin local wrapper (e.g. budget's `src/lib/server/actions/admin-guard.ts`). Extend the shared module rather than forking a local copy.

### The Admin area comes from `packages/admin-ui`

`@sheppakai/admin-ui` holds styled Svelte components, so it is separate from `packages/shared`. Why, and what stays per app: `docs/adr/0002-shared-admin-pages.md`.

- `AdminLayout.svelte` is the header and tabs (`subtitle`, `extraTabs` for pages only one app has, `class` for the app's page padding). `ApiLogsPage.svelte` and `api-logs-load` (`createApiLogsLoad`) are the API logs page. `ApiKeysPage.svelte` (takes the app's `scopes`) and `api-keys-load` (`createApiKeysLoad`) are the API keys page; its form schema and actions come from `@sheppakai/shared/api-key-admin`. `UsersPage.svelte` (takes `removalNote`, what happens to a removed user's data in this app) and `users-load` (`createUsersLoad`) are the Users page; its actions come from `@sheppakai/shared/admin-user-actions`.
- An app keeps thin route files under `(app)/admin/` that pass in its own `assertAdmin`, database access and logger. Every admin page load calls `assertAdmin` itself: page and layout loads run in parallel.
- Style only with theme names all four apps define (`background`, `foreground`, `card`, `popover`, `muted`, `accent`, `primary`, `destructive`, `border`, `input`, `ring`, plus the `-foreground` pairs of `card`, `popover`, `muted`, `accent` and `primary`). `positive`, `warning`, `rule` and the `data-open:` variants exist only in some apps, and Tailwind drops an unknown class silently. Use `data-[state=open]:`. Name a colour on every border (`border border-border`, `divide-y divide-border`): Meal Planner has no default one.
- Tailwind finds the package's classes through the `@source` line in each app's `app.css`.
- Export a component under a name ending in `.svelte`, or `svelte-check` can't resolve it in the apps.

### DB column naming differs per app

| App         | DB columns                                                   |
| ----------- | ------------------------------------------------------------ |
| synapse     | **camelCase** (`emailVerified`, `userId`, `createdAt`)       |
| budget      | **snake_case** (Drizzle fields stay camelCase in TypeScript) |
| mealplanner | **snake_case** (Drizzle fields stay camelCase in TypeScript) |
| invest      | **snake_case** (Drizzle fields stay camelCase in TypeScript) |

Don't port one app's convention into another.

---

## Svelte / SvelteKit patterns

### Official Svelte tools

The `svelte` plugin (`sveltejs/ai-tools`, enabled in `.claude/settings.json`) provides the Svelte MCP server, the `svelte-core-bestpractices` and `svelte-code-writer` skills, and the `svelte-file-editor` agent.

- For Svelte or SvelteKit questions, call `list-sections` first, then `get-documentation` for every relevant section. Don't answer from memory.
- After writing or editing Svelte code, run `svelte-autofixer` with the installed Svelte version, and repeat until only the suggestions below are left. Fix every issue, and never rewrite code just to silence these:
  - "Use an attachment instead of an action" for superForm's `enhance`. Superforms still types it as an action, so those forms stay on `use:`. `enhance` from `$app/forms` is an attachment: `{@attach enhance()}` or `{@attach enhance(submitFn)}`. For any other action, use `{@attach fromAction(action)}` in new code.
  - "You are calling a function inside an $effect", once you've checked that the function doesn't assign state.
  - "`svelte-ignore` comment is used, but not warned": the autofixer misses `state_referenced_locally` warnings that `svelte-check` does report. Remove the comment only if `pnpm check` stays clean without it.
  - `SvelteDate` / `SvelteMap` / `SvelteSet` for a value that is built inside a function or `$derived` and not mutated afterwards.
  - State assigned in an `$effect`, for the exceptions listed under Conventions.
- Use the `svelte-file-editor` agent for larger `.svelte` work, to keep docs and autofixer output out of the main context.
- Where the plugin's advice conflicts with this file, this file wins.

### Conventions

- Svelte 5 runes only: `$state`, `$derived`, `$effect`, `$props`, `$bindable`. No `$:` reactive statements.
- Forms submit through SvelteKit form actions with `enhance` (which revalidates for you): `use:enhance` for superForm's, `{@attach enhance()}` for the one from `$app/forms`, e.g. `<form method="POST" action="?/delete" {@attach enhance()}>`. Never listen for `submit` on `window` or call `invalidateAll()` from a DOM listener.
- **Any form with a field the user types into or picks from goes through sveltekit-superforms**: `superForm` on the client (initialised once; use `defaults(zod4Client(schema))` when the load has no form) and `superValidate` in the action. Plain `{@attach enhance(…)}` with `actionMessage()` is only for button-only forms (hidden inputs plus a submit: delete, confirm, toggle, sign-out).
- Never `fetch` a form action (`fetch('?/…')`, the `x-sveltekit-action` header) from a component to save data. To submit without a visible form, keep a hidden superForm and call its `submit()`. The only exceptions are drag-and-drop saves (Synapse Task board, Topic Queue), which have no form to enhance, and the Synapse Daily Agenda forms (see `docs/ERROR_HANDLING_POLICY.md`).
- After a manual `fetch` to an API route, call `invalidateAll()` from `$app/navigation`.
- Avoid `onMount` unless you need a browser-only API (canvas, IntersectionObserver, measurements) or a third-party library init. Fetch data in `+page.server.ts` loads.
- `$effect` is an escape hatch; don't assign state in one to keep it in sync. Use `$derived` (assignable, for a value the user can override until its source changes), do the work in the event handler, listen with `<svelte:window>` / `<svelte:document>`, or use `{@attach}` for DOM libraries. Assigning state in an `$effect` is right only for:
  - browser-only values that must not differ during hydration (`isPasskeySupported()`, the reader's local date, `sessionStorage`);
  - timers and other external sources that need cleanup;
  - a URL param that sets a value the user can then change (Budget's `?category=`);
  - filling a superForm's `$form`, or state edited alongside it, when the entry being edited changes.
- Use element event attributes (`onclick={...}`), not `addEventListener`.
- Read page info from `page` in `$app/state`, not `$app/stores`.

---

## Reviews

When asked for a review, lead with findings (bugs, regressions, risks, missing tests) ordered by severity, each with a file reference. Keep any summary short and after the findings. If there are no findings, say so and name remaining test gaps.

---

## Shared toolkit

Shared skills, agents and commands for all four apps live in the repo-root `.claude/` folder — it is the single source; there are no copies under `.github/`. There are two exceptions: Svelte skills come from the `svelte` plugin (see "Official Svelte tools"), and pnpm links skills shipped by the packages approved under `permissions` in `pnpm-workspace.yaml` into `.claude/skills/` on install. Those links are gitignored; don't edit them.

- **Skills:** `better-auth-best-practices`, `shadcn-svelte-components`, `tailwind-patterns`, `brevo-email-log` (checks Brevo's transactional email event log to verify whether a specific email actually sent/delivered/bounced — all four apps send through the same Brevo account) and `restore-db-backup`.
- **Agents:** `code-structure-reviewer` and `security-reviewer` (in `.claude/agents/`) are available on demand — invoke them when you want a structural or security pass on a change, not automatically on every PR. They aren't wired into any automated hook.

---

## Agent skills

### Issue tracker

GitHub Issues in `glennsyang/sheppakai-apps`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: one context per app (`apps/budget`, `apps/invest`, `apps/mealplanner`, `apps/synapse`). Repo-wide ADRs go in `docs/adr/`. See `docs/agents/domain.md`.
