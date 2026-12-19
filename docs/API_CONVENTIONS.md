# External API conventions (`/api/v1`)

Shared rules for the JSON APIs that `budget`, `synapse`, `mealplanner` and `invest` expose to tools
outside the web UI, such as a personal AI assistant, a script or a future mobile client. Each app's
own endpoint list and scopes are in its `docs/API.md`:

- [apps/budget/docs/API.md](../apps/budget/docs/API.md)
- [apps/synapse/docs/API.md](../apps/synapse/docs/API.md)
- [apps/mealplanner/docs/API.md](../apps/mealplanner/docs/API.md)
- [apps/invest/docs/API.md](../apps/invest/docs/API.md)

The shared code is in `packages/shared`: `bearer-token.ts` parses the header and
`api-response.ts` builds the response envelope.

## Authentication

Every request must include:

```
Authorization: Bearer <key>
```

- The key is **only** ever read from the `Authorization` header. It is never accepted as a
  query parameter, and a browser session cookie is never accepted as a fallback. The two
  auth paths are fully independent.
- Keys are created and revoked by an admin in the app's web UI (each app's `API.md` says
  where). The plaintext key is shown exactly once, at creation time. Only a hash is stored,
  so if you lose a key, revoke it and create a new one.
- Each key is scoped to a specific set of permissions and can optionally expire. Give a key
  only the scopes for the endpoints it will call.
- Each key has its own rate limit. Requests beyond it return `429`.
- Every write, successful or failed, is recorded in an internal audit log with the key that
  made it, so you can trace what an external tool did.

## Content type on writes

Send `Content-Type: application/json` with every `POST`, `PUT`, `PATCH` and `DELETE`, even with no
body. SvelteKit's cross-site check refuses one without it before the route runs: a plain-text `403`,
not the envelope below, and no audit entry. The dev server skips the check, so it only shows in a
production build.

## Data visibility model

Visibility/ownership semantics are **app-specific** and are documented in each app's `docs/API.md`.

- Some apps may expose user-isolated records.
- Some apps may intentionally expose shared records to any authorized key.

Do not assume per-user isolation unless the app-specific API docs explicitly say so.

## Response shape

Every response is one of exactly two shapes:

```jsonc
// Success
{ "data": /* endpoint-specific payload */ }

// Failure
{ "error": { "code": "some_code", "message": "Human-readable explanation" } }
```

| HTTP status | `error.code`                                             | Meaning                                                                                                                                                                              |
| ----------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 401         | `missing_header` / `invalid_scheme` / `malformed_header` | No `Authorization` header, wrong scheme, or malformed value                                                                                                                          |
| 401         | `invalid_api_key`                                        | Key doesn't exist, is disabled, expired, or lacks the scope the endpoint requires (deliberately indistinguishable from an unknown key, so a caller can't probe which reason applies) |
| 401         | `unauthorized`                                           | Session-authenticated in-app JSON routes (not `/api/v1`): no signed-in user                                                                                                          |
| 404         | `not_found`                                              | The record named by the URL doesn't exist (in synapse and invest, also when it belongs to another user)                                                                              |
| 409         | `conflict`                                               | The request breaks a rule about the current state of the data (e.g. a duplicate, or a record already taken); the endpoint documents its `error.reason` values |
| 429         | `rate_limited`                                           | This key's rate limit or request quota was exceeded. Wait and retry                                                                                                                  |
| 400         | `validation_failed`                                      | Request body or query parameters failed validation                                                                                                                                   |
| 400         | `invalid_json`                                           | Request body wasn't valid JSON                                                                                                                                                       |
| 500         | `internal_error`                                         | Something went wrong server-side; check the server logs                                                                                                                              |

A route that asks an outside provider can also answer `502` or `503` with `internal_error`, or `429`
with `rate_limited`, when the provider fails or its own allowance is used up. `error.reason` then says
which.

An error may also carry an optional `error.reason`: a stable, machine-readable string that says
which rule failed when several share one `code` (for example, which kind of `409 conflict` it was).
Endpoints that set it document their reasons.

This is the JSON form of the form-action contract in
[ERROR_HANDLING_POLICY.md](./ERROR_HANDLING_POLICY.md).

## Common query parameters

- `startDate` / `endDate`: `YYYY-MM-DD`, and must be given together.
- `limit`: 1–200, default 50.

## CORS

No `Access-Control-Allow-Origin` header is ever returned. The API is for server-to-server or
script use (curl, a backend job, an assistant's tool call), not for browser JavaScript on
another site.

## Out of scope

- OAuth2/third-party app authorization. API keys are the only supported external auth mechanism.
- Write access to user/auth-management endpoints.
- Webhooks.
