# Sentry Wiring Strategy

Single source of truth for how Sentry is wired into `hooks.server.ts` /
`hooks.client.ts` across the four apps (`apps/synapse`, `apps/budget`,
`apps/mealplanner`, `apps/invest`).

## Projects

One Sentry project per app in the `sheppakai` org. The project slug is set in the app's
`vite.config.ts` (`sentrySvelteKit`, for source-map upload); the public DSN is the `SENTRY_DSN`
default in the app's `src/env.ts`.

| App           | Sentry project          |
| ------------- | ----------------------- |
| `budget`      | `sheppakai-budget`      |
| `invest`      | `sheppakai-invest`      |
| `mealplanner` | `sheppakai-mealplanner` |
| `synapse`     | `synapse`               |

## `sentryHandle()` — used in all four

`hooks.server.ts` wires `Sentry.sentryHandle()` first in the `handle` sequence:

```ts
export const handle = sequence(
  Sentry.sentryHandle(),
  createServerHandle({
    auth,
    logger,
    allowedEmails,
    dev,
    building,
    protectedRoutes: ["/(app)"],
  }),
);
```

`createServerHandle` and `createHandleError` live in `packages/shared/src/server-handle.ts`;
`Sentry.init` stays in each app's `hooks.server.ts`.

All four apps already set `tracesSampleRate: 1.0` in their server `Sentry.init`, and
`sentryHandle()` is what actually turns that into per-request tracing spans and
distributed-trace header propagation server-side; it also lets Sentry read the same
per-request CSP nonce SvelteKit generates (see [CSP.md](./CSP.md)). Without it, the
`tracesSampleRate` setting is inert.

## `handleError` — never wrapped with `handleErrorWithSentry()` server-side

The shared logger (`packages/logger`, re-exported as each app's `#lib/server/logger`)
already forwards unhandled errors to Sentry:
`logger.error()` calls `Sentry.captureException()` (or `captureMessage()` for non-`Error`
values) internally whenever it's invoked outside dev. `handleError` (`createHandleError`)
calls `logger.error('Unhandled server error', ...)` on every unhandled error, so wrapping
`handleError` itself with `Sentry.handleErrorWithSentry()` would double-report every one
of them. `createHandleError` documents this with a comment directly above it.

**Client-side is different**: `hooks.client.ts` in all four apps exports
`handleError = initClientSentry({ dsn, enabled })` from
`packages/shared/src/sentry-client.ts`, which runs `Sentry.init` and returns
`Sentry.handleErrorWithSentry()`. No structured logger runs in the browser, so nothing is
reported twice. All four also pass `suppressRouterWarnings: true`, which
hides SvelteKit's `history.pushState` / `replaceState` console warnings.

## `Sentry.init` options

All four apps are on SDK v11 (one version, pinned in the `pnpm-workspace.yaml` catalog) and share the same options.

| option             | client                 | server                         | why                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------ | ---------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dsn`              | app's public DSN       | app's public DSN               |                                                                                                                                                                                                                                                                                                                                                                              |
| `enabled`          | `!dev`                 | `!dev`                         | Local dev shares the prod DSN, so it must not report.                                                                                                                                                                                                                                                                                                                        |
| `tracesSampleRate` | `0.2`                  | `1.0`                          | paired with `sentryHandle()` server-side (see above)                                                                                                                                                                                                                                                                                                                         |
| `dataCollection`   | `sentryDataCollection` | `sentryDataCollection`         | v11 replaced `sendDefaultPii` with this, and **leaving it unset collects everything** (cookies, bodies, user info, IPs), including the Better Auth session cookie server-side. `packages/shared/src/sentry-data-collection.ts` (re-exported by each app's `src/lib/sentry-data-collection.ts`) pins the v10-equivalent baseline; requestId is the only prod correlation key. |
| `beforeSend`       | not set                | `scrubSensitivePathsFromEvent` | Masks reset-password tokens carried in URL paths.                                                                                                                                                                                                                                                                                                                            |
| `beforeSendSpan`   | not set                | `scrubSensitivePathsFromSpan`  | The same, for tracing spans.                                                                                                                                                                                                                                                                                                                                                 |
| `attachStacktrace` | default                | `false`                        | `logger.warn`/`logger.error` report via `captureMessage`; v11 would otherwise attach a synthetic call-site stack trace and regroup existing issues.                                                                                                                                                                                                                          |

`enableLogs` is not set: nothing uses `Sentry.logger`. The client options are set once, in
`initClientSentry`; each `hooks.server.ts` has its own `Sentry.init({...})` with a comment on
`dataCollection`, so nobody drops it when copying config.

## Cron monitors

`createCronHandler` (`packages/shared/src/cron.ts`) takes an optional `monitor` (`slug`, `schedule`,
`checkinMargin`, `maxRuntime`). When set, the job runs inside `Sentry.withMonitor`, which upserts the
monitor and sends `in_progress` → `ok` / `error` check-ins (timezone `Etc/UTC`, unless a `plan` gives one). Sentry then alerts on
**missed** and **failed** runs.

An optional `plan` decides per call, before the job runs: `{ skip: true, result }` answers a 200 with
`result` and sends **no** check-in (or, with `checkIn`, one `ok` check-in for a slot whose work
already ran, e.g. invest's Daily update forced earlier that day); `{ skip: false, schedule, timezone }` runs the job and checks in
with that schedule and time zone instead of the static ones. Invest's Daily update uses it: the
workflow triggers hourly, only the trigger at the admin-set Daily update time runs, and each check-in
carries `0 <hour> * * *` in `APP_TIME_ZONE`, so a changed time (or a DST change in that zone) carries
through by upsert.

- Check-ins are only sent for **authorized** runs. A 401 (e.g. `CRON_SECRET` drift) sends nothing, so it
  shows up as a missed run.
- No check-ins when `NODE_ENV !== 'production'` (same rule as the logger's `IS_DEV`).
- Without a `plan`, `schedule` must match the `cron:` line in the app's workflow exactly (no app uses a
  static schedule today). With a `plan` that gives the schedule (invest), the workflow triggers
  more often than the monitor expects and the no-op triggers send nothing.
- `checkinMargin` is 30 min because GitHub Actions scheduled runs are often 10–30 min late.

| App    | Route                    | Workflow                  | Slug                  |
| ------ | ------------------------ | ------------------------- | --------------------- |
| invest | `/api/cron/daily-update` | `invest-daily-update.yml` | `invest-daily-update` |

The Sentry plan includes one cron monitor, and it belongs to invest's Daily update. Synapse's email
notifications and Budget's weekly summary have no monitor: GitHub's failed-workflow email covers their
failed runs.

**Manual step:** in the Sentry UI (Crons → monitor → Alerts), make sure each monitor's alert notifies by
email or push.

## Changing this strategy

1. Update `apps/<app>/src/hooks.server.ts` / `hooks.client.ts` for the affected app(s).
2. Update this file so it stays the single source of truth.
3. Verify: `pnpm --filter <app> check:all`, then a manual smoke check (`pnpm --filter <app> dev`, load a page,
   confirm no Sentry init errors in the console and that request logging still works).
