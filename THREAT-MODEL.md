# Threat model: sheppakai-apps (budget + shared packages)

<!-- threat-model-format: 1 -->

This version models `apps/budget`, `packages/shared` and `packages/logger`; synapse, invest and mealplanner are not modelled yet.

## System

pnpm monorepo of SvelteKit apps. Budget is a personal and household finance app plus side-business
bookkeeping. Each app is one Node process (adapter-node) on Fly.io (region iad), with SQLite on a Fly
volume, behind Fly's proxy with `force_https` (`apps/budget/fly.toml`). It is reachable from the internet.
Users are a small fixed household: public sign-up is off (`packages/shared/src/auth-config.ts`
`disableSignUp`) and sign-in is limited to `ALLOWED_EMAILS`. Budget data is intentionally shared between
household users (`apps/budget/docs/API.md`). Tests, `scripts/`, `docs/` and `.github/semgrep/` do not ship.
GitHub Actions deploy the apps, trigger cron endpoints and take encrypted DB backups.

## Principals

- P1 Anonymous internet user: anyone who reaches the Fly hostname. Controls: every request path, header,
  query and body, including `/api/auth/*`, the `(auth)` pages, `/api/v1/*`, `/api/cron/*`, `/api/healthz`.
  Trusted for: nothing.
- P2 Holder of a stolen or leaked API key with limited scopes. Controls: JSON bodies and query parameters
  of `/api/v1/*`. Trusted for: the scopes on that key only.
- P3 Allowlisted household user (non-admin). Controls: form actions and loads in `(app)`, receipt image
  uploads, profile, passkeys, push subscriptions. Trusted for: reading and writing all shared household
  budget data. Not trusted for: admin actions, other users' accounts, credentials, sessions or API keys.
- P4 Admin (user id in `ADMIN_USER_IDS`, or better-auth admin role). Controls: user management, API key
  creation and revocation, API logs, archived goals, deleted customers. Trusted for: all of the above.
- P5 Third-party responses: Gemini/Claude vision output for receipt scans, Brevo, Web Push services,
  ntfy. Controls: the response body that the app parses and stores. Trusted for: nothing beyond the data.
- P6 GitHub Actions and the Fly operator. Controls: secrets, deploys, cron triggers, backups. Trusted
  for: everything.

## Assets

- A1 Household financial records: expenses, income, budgets, savings, receipts, customers and jobs.
- A2 Accounts: passwords, sessions, passkeys, verification and reset tokens, the email allowlist.
- A3 API keys (stored hashed) and their scopes; the API audit log.
- A4 Server secrets: `BETTER_AUTH_SECRET`, `CRON_SECRET`, AI provider keys, Brevo key, VAPID private key,
  Sentry DSN and auth token, backup passphrase.
- A5 Paid quota of AI providers and Brevo.
- A6 Customers' personal data in the window-cleaning tracker (names, addresses, contact details).

## Wanted

- W1 A P1 request reads or writes household data, or reaches any `(app)` load or action, without a valid
  allowlisted session. Where: S1, S2, S3. Why: the app is on the open internet.
- W2 An `/api/v1` key does something outside its scopes, works after revocation, expiry, ban or removal
  from the allowlist, or is accepted from a query parameter or cookie. Where: S3.
- W3 A non-admin P3 performs an admin action (create or ban users, mint API keys, read API logs, restore
  deleted records). Where: S2, S4.
- W4 Account takeover: password reset or verification token reuse, session that survives ban, allowlist
  removal or password reset, passkey added to another user's account. Where: S1, S4.
- W5 Stored script execution, or an AI or third-party response that injects markup or writes data outside
  the intended record. Where: S2, S5.
- W6 Unauthenticated triggering of cron jobs or spend of AI/email quota. Where: S3, S5.
- W7 Leak of A4 secrets or session cookies into logs, Sentry, emails or client bundles. Where: S6.

## Not wanted

- N1 A household user reading or changing another household user's budget records. Reason: shared
  household by design. Source: `apps/budget/docs/API.md` "Data visibility model";
  `docs/security-review/2026-11-26-full-review.md`.
- N2 The production container runs as root. Reason: accepted risk. Source: issue #131.
- N3 CSP `unsafe-inline` for styles. Reason: needed by layerchart and bits-ui, scripts stay nonce-locked.
  Source: `docs/security-review/2026-10-21-review.md`.

## Validation

- V1 A finding names the principal (P1–P6), the request or action they send, and the handler path to the
  operation, with file and line of each step.
- V2 An authorization finding names the guard that a peer route calls and this route does not.
- V3 Unit tests that cover controls run with `pnpm --filter budget test` and `pnpm --filter @sheppakai/shared test`.

## Surfaces

### S1 Authentication and sessions

- paths: `packages/shared/src/auth-*.ts`, `packages/shared/src/better-auth-errors.ts`, `packages/shared/src/passkey-client.ts`, `packages/shared/src/forgot-password-response.ts`, `apps/budget/src/lib/server/auth.ts`, `apps/budget/src/lib/server/auth/**`, `apps/budget/src/lib/server/auth-route-actions.ts`, `apps/budget/src/routes/(auth)/**`, `apps/budget/src/routes/api/auth/**`
- reached by: P1, P3
- input: sign-in, forgot and reset password, verify-email, passkey and better-auth API requests
- invariants:
  - I1 Public sign-up is refused. Enforced: `packages/shared/src/auth-config.ts` `disableSignUp`.
  - I2 Only allowlisted emails get a session. Enforced: `packages/shared/src/auth-allowlist.ts` `createAllowlistBeforeHook`.
  - I3 Verification tokens are stored hashed. Enforced: `packages/shared/src/auth-config.ts` `storeIdentifier`.
  - I4 Forgot-password responses do not reveal whether an account exists. Enforced: `packages/shared/src/forgot-password-response.ts`.
- sinks: session creation, password change, passkey registration

### S2 App pages, loads and form actions

- paths: `packages/shared/src/server-handle.ts`, `apps/budget/src/hooks.server.ts`, `apps/budget/src/routes/(app)/**`, `apps/budget/src/routes/+*.ts`, `apps/budget/src/lib/server/actions/**`, `apps/budget/src/lib/server/db/**`, `apps/budget/src/lib/server/budgets/**`, `apps/budget/src/lib/server/dashboard/**`, `apps/budget/src/lib/server/insights/**`, `apps/budget/src/lib/server/savings/**`, `apps/budget/src/lib/server/window-cleaning/**`, `apps/budget/src/lib/server/receipts/**`
- reached by: P3, P4 (P1 must be stopped)
- input: form fields, query parameters, uploaded receipt images
- invariants:
  - I5 Every route under `(app)` redirects a request without a session before any load or action runs. Enforced: `packages/shared/src/server-handle.ts` `createServerHandle` (`protectedRoutes`).
  - I6 Every request re-checks the allowlist and ban, and revokes a disallowed session. Enforced: `packages/shared/src/server-handle.ts` `isUserAccessAllowed`.
  - I7 Form inputs are validated with Zod via superforms before a write. Enforced: `apps/budget/src/lib/server/actions/crud-helpers.ts` `createCrudActions`.
- sinks: Drizzle writes to SQLite, rendered HTML

### S3 Machine endpoints: external API, cron, health

- paths: `apps/budget/src/routes/api/v1/**`, `apps/budget/src/routes/api/cron/**`, `apps/budget/src/routes/api/healthz/**`, `apps/budget/src/lib/server/api/**`, `apps/budget/src/lib/api-scopes.ts`, `packages/shared/src/api-*.ts`, `packages/shared/src/bearer-token.ts`, `packages/shared/src/cron.ts`, `packages/shared/src/healthz.ts`, `packages/shared/src/rate-limiter.ts`
- reached by: P1, P2, P6
- input: bearer token, JSON body, query parameters
- invariants:
  - I8 Every `/api/v1` handler calls `requireApiKey` with the scope of its operation before any read or write. Enforced: `apps/budget/src/lib/server/api/require-api-key.ts`, `packages/shared/src/api-key.ts` `createRequireApiKey`.
  - I9 A key works only if its owner exists, is not banned, is allowlisted and is admin. Enforced: `packages/shared/src/api-key.ts`.
  - I10 The key is read only from the `Authorization` header. Enforced: `packages/shared/src/bearer-token.ts` `parseBearerToken`.
  - I11 Cron endpoints compare `CRON_SECRET` (min length) in constant time. Enforced: `packages/shared/src/cron.ts` `verifyCronAuthorization`.
  - I12 Every API write is audit-logged. Enforced: `apps/budget/src/lib/server/api/handle-write.ts` `handleApiWrite`.
- sinks: DB writes, outbound email from the weekly summary job

### S4 Admin area

- paths: `apps/budget/src/routes/(app)/admin/**`, `apps/budget/src/lib/server/actions/admin-guard.ts`, `apps/budget/src/lib/server/actions/auth-guard.ts`, `packages/shared/src/admin-*.ts`, `packages/shared/src/api-key-admin.ts`, `packages/shared/src/profile-actions.ts`
- reached by: P3, P4
- input: admin form fields (user ids, roles, key scopes)
- invariants:
  - I13 Every admin action goes through `adminFormAction` and rejects non-admins. Enforced: `packages/shared/src/admin-form-action.ts` `createAdminFormAction`.
  - I14 Admin loads refuse non-admins. Enforced: `apps/budget/src/routes/(app)/admin/+layout.server.ts`.
- sinks: user creation and ban, API key minting

### S5 Outbound and third-party data

- paths: `packages/shared/src/ai-vision.ts`, `packages/shared/src/ai-research.ts`, `packages/shared/src/ai-provider.ts`, `packages/shared/src/claude-messages.ts`, `packages/shared/src/image-resize.ts`, `packages/shared/src/email.ts`, `packages/shared/src/ntfy.ts`, `packages/shared/src/web-push*.ts`, `packages/shared/src/push-*.ts`, `apps/budget/src/lib/server/receipt-scan/**`, `apps/budget/src/lib/server/email/**`, `apps/budget/src/lib/server/push/**`, `apps/budget/src/lib/server/notifications/**`, `apps/budget/src/lib/server/jobs/**`
- reached by: P3 (uploads, push subscriptions), P5 (responses), P6 (cron)
- input: receipt image bytes, push subscription endpoints, model output JSON, web search results
- invariants:
  - I15 Receipt images are size-limited before they are sent to a provider. Enforced: `packages/shared/src/ai-vision.ts` (`MAX_AI_IMAGE_BYTES`).
- sinks: fetch to Anthropic, Gemini, Brevo, push endpoints, ntfy

### S6 Security headers, logging and error reporting

- paths: `packages/shared/src/server-handle.ts`, `packages/shared/src/sensitive-path.ts`, `packages/shared/src/sentry-*.ts`, `packages/shared/src/log-pseudonym.ts`, `packages/logger/**`, `apps/budget/src/hooks.*.ts`, `apps/budget/src/lib/sentry-data-collection.ts`
- reached by: P1
- input: request URLs and headers that reach logs and Sentry
- invariants:
  - I16 Sentry does not collect cookies, bodies or full headers, and reset tokens in paths are masked. Enforced: `apps/budget/src/hooks.server.ts` `sentryDataCollection`, `scrubSensitivePathsFromEvent`.
- sinks: Sentry, structured logs

## Global invariants

- G1 No secret from `$app/env/private` reaches a client bundle or a response body.
- G2 Auth redirects caught in try/catch are re-thrown. Enforced: `scripts/check-redirect-throws.mjs`.
