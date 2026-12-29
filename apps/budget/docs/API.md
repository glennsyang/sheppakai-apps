# External API (`/api/v1`)

A small JSON API for driving sheppakai-budget from outside the web UI. Authentication, the response
envelope, error codes, CORS and what's out of scope are shared by every app and documented in
[docs/API_CONVENTIONS.md](../../../docs/API_CONVENTIONS.md). This file covers what's specific to
budget.

## Keys

Created and revoked by an admin from **Admin → API Keys** (`/admin/api-keys`).

## Data visibility model (important)

Budget's API is intentionally **shared-household**, not user-isolated:

- A valid authorized API key can access shared budget data across household users.
- Endpoints are not designed to hide one household member's records from another household member.

This is intentional for the budget app's collaborative household model.

Records that belong to someone include their owner as `user`, with only `id` and `name`. Email, role
and ban details are never returned (`src/lib/server/api/public-user.ts`).

## Scopes

| Scope                           | Grants                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| `transactions:read`             | `GET /api/v1/expenses`                                                                  |
| `transactions:write`            | `POST /api/v1/expenses`                                                                 |
| `budgets:read`                  | `GET /api/v1/budgets`                                                                   |
| `categories:read`               | `GET /api/v1/categories`                                                                |
| `dashboard:read`                | `GET /api/v1/dashboard`                                                                 |
| `income:read`                   | `GET /api/v1/income`                                                                    |
| `income:write`                  | `POST /api/v1/income`                                                                   |
| `recurring:read`                | `GET /api/v1/recurring-bills`                                                           |
| `recurring:markPaid`            | `PATCH /api/v1/recurring-bills/:id`                                                     |
| `windowCleaningCustomers:read`  | `GET /api/v1/window-cleaning/customers`                                                 |
| `windowCleaningCustomers:write` | `POST /api/v1/window-cleaning/customers`, `PATCH /api/v1/window-cleaning/customers/:id` |
| `windowCleaningJobs:read`       | `GET /api/v1/window-cleaning/jobs`                                                      |
| `windowCleaningJobs:write`      | `POST /api/v1/window-cleaning/jobs`                                                     |
| `contributions:write`           | `POST /api/v1/savings/goals/:id/contributions`                                          |

## Endpoints

### `GET /api/v1/expenses`

Requires `transactions:read`. Query parameters (all optional):

- `startDate` / `endDate` — `YYYY-MM-DD`, must be given together
- `categoryId`
- `limit` — only applies when no date range is given; 1-200, default 50

```bash
curl -H "Authorization: Bearer sk_live_xxx" \
  "https://budget.example.com/api/v1/expenses?startDate=2026-08-01&endDate=2026-08-31"
```

### `POST /api/v1/expenses`

Requires `transactions:write`. Body:

```bash
curl -X POST -H "Authorization: Bearer sk_live_xxx" -H "Content-Type: application/json" \
  -d '{
    "amount": 42.50,
    "payee": "Grocery Store",
    "notes": "Weekly shop",
    "date": "2026-08-12",
    "categoryId": "cat_123",
    "excludedFromBudget": false
  }' \
  "https://budget.example.com/api/v1/expenses"
```

Returns `201` with the created expense (including its resolved category and owner) on success. Every
write — successful or failed — is recorded in an internal audit log with the key that made it, so
activity from an external tool is traceable if something looks wrong.

### `GET /api/v1/budgets`

Requires `budgets:read`. Query parameters:

- `year` — required
- `month` — optional; when omitted, returns the whole year's budgets

```bash
curl -H "Authorization: Bearer sk_live_xxx" \
  "https://budget.example.com/api/v1/budgets?year=2026&month=8"
```

### `GET /api/v1/categories`

Requires `categories:read`. No parameters.

```bash
curl -H "Authorization: Bearer sk_live_xxx" "https://budget.example.com/api/v1/categories"
```

### `GET /api/v1/dashboard`

Requires `dashboard:read`. The same summary numbers the Dashboard page computes (totals, budget
progress, spending trends, savings goals). It carries no expense or budget records: list those with
`GET /api/v1/expenses` (`transactions:read`) and `GET /api/v1/budgets` (`budgets:read`). Query
parameters:

- `mode` — `monthly` (default) or `yearly`
- `month` / `year` — for `mode=monthly`
- `year` / `view` (`current` or `full`) — for `mode=yearly`

Monthly-only fields include:

- `cashFlow` — the month's cash flow on today's date (app time zone), the same numbers the page
  shows: `status` (`past`, `current` or `future`), `daysInMonth`, `daysElapsed`, `daysRemaining`
  (today included), `safeToSpend: { remaining, perDay }`, `budgetLeftPerDay`, and `forecast`
  (month-end projection: `dailyRate`, `discretionaryEnd`, `totalEnd`, `expectedIncome`, `net`,
  `baselineWeeks`; `null` outside the current month).
- `monthlyInOutData[]` — `{ month, monthKey, in, out }` for up to six months ending at the selected
  one, skipping future months. `monthKey` is `YYYY-MM`.

Yearly-only fields include:

- `timeRangeData[]` — `{ month, monthKey, in, out, budgeted }` per chart month. `monthKey` is
  `YYYY-MM`, so months from the prior year can be told apart. `budgeted` is that month's category
  budgets plus recurring, matching the monthly `plannedExpensesTotal`.
- `excludedExpenses[]` — `{ id, date, payee, notes, amount, categoryName }` for every
  excluded-from-budget expense in the calendar year, newest first. They sum to
  `excludedExpensesTotal`.

```bash
curl -H "Authorization: Bearer sk_live_xxx" \
  "https://budget.example.com/api/v1/dashboard?mode=monthly&month=8&year=2026"
```

### `GET /api/v1/income`

Requires `income:read`. Query parameters (all optional):

- `startDate` / `endDate` — `YYYY-MM-DD`, must be given together
- `month` / `year` — `year` is required when `month` is given; `year` alone lists the whole year
- `limit` — only applies when no date range or month/year is given; 1-200, default 50

A date range, month or year is listed oldest first. Without one, the newest entries are listed,
newest first.

```bash
curl -H "Authorization: Bearer sk_live_xxx" \
  "https://budget.example.com/api/v1/income?month=8&year=2026"
```

### `POST /api/v1/income`

Requires `income:write`. Body:

```bash
curl -X POST -H "Authorization: Bearer sk_live_xxx" -H "Content-Type: application/json" \
  -d '{
    "name": "Freelance payment",
    "description": "Invoice #42",
    "date": "2026-08-12",
    "amount": 500
  }' \
  "https://budget.example.com/api/v1/income"
```

### `GET /api/v1/recurring-bills`

Requires `recurring:read`. No parameters — returns every active recurring bill.

```bash
curl -H "Authorization: Bearer sk_live_xxx" "https://budget.example.com/api/v1/recurring-bills"
```

### `PATCH /api/v1/recurring-bills/:id`

Requires `recurring:markPaid` — a narrower scope than a general write, so a key can be issued that
only toggles paid status. Body:

```bash
curl -X PATCH -H "Authorization: Bearer sk_live_xxx" -H "Content-Type: application/json" \
  -d '{ "paid": true }' \
  "https://budget.example.com/api/v1/recurring-bills/rec_123"
```

Returns `404` (`not_found`) if the id doesn't exist.

### `GET /api/v1/window-cleaning/customers`

Requires `windowCleaningCustomers:read`. No parameters — returns every active (non-deleted)
customer, each with its status as of today (app time zone):

- `totalEarned` — Revenue (amount charged + tip) across all their jobs
- `lastJobDate` — date of their latest job, or `null`
- `hourlyRate` / `tipPct` — Revenue per logged hour and tips as a share of charges, or `null`
- `reclean` — `{ intervalDays, dueDate, overdueDays }`, or `null` when there's no interval to go on
- `overdue` — `true` for an Overdue Customer (their reclean interval has passed since the last job)

Jobs themselves aren't nested; fetch them from `GET /api/v1/window-cleaning/jobs`.

```bash
curl -H "Authorization: Bearer sk_live_xxx" \
  "https://budget.example.com/api/v1/window-cleaning/customers"
```

### `POST /api/v1/window-cleaning/customers`

Requires `windowCleaningCustomers:write`. Body:

```bash
curl -X POST -H "Authorization: Bearer sk_live_xxx" -H "Content-Type: application/json" \
  -d '{
    "name": "Jane Doe",
    "address": "123 Main St",
    "city": "Vancouver"
  }' \
  "https://budget.example.com/api/v1/window-cleaning/customers"
```

### `PATCH /api/v1/window-cleaning/customers/:id`

Requires `windowCleaningCustomers:write`. A full replace of the editable fields (matches the UI's
update behavior), not a partial patch. Returns `404` (`not_found`) if the id doesn't exist, or `404`
with `This customer has been deleted.` for a Deleted Customer (nothing is changed).

```bash
curl -X PATCH -H "Authorization: Bearer sk_live_xxx" -H "Content-Type: application/json" \
  -d '{
    "name": "Jane Doe",
    "address": "456 Elm St",
    "city": "Vancouver"
  }' \
  "https://budget.example.com/api/v1/window-cleaning/customers/cust_123"
```

### `GET /api/v1/window-cleaning/jobs`

Requires `windowCleaningJobs:read`. Query parameters (all optional, applied in this priority order):

- `customerId` — jobs for one customer
- `month` / `year` — `year` is required when `month` is given
- `year` — a whole year's jobs
- (none) — every job

Each job's `customer` holds only `id` and `name` (here and in the `POST` response). Contact details
need `windowCleaningCustomers:read` (`GET /api/v1/window-cleaning/customers`).

```bash
curl -H "Authorization: Bearer sk_live_xxx" \
  "https://budget.example.com/api/v1/window-cleaning/jobs?customerId=cust_123"
```

### `POST /api/v1/window-cleaning/jobs`

Requires `windowCleaningJobs:write`. Returns `404` (`not_found`) when `customerId` is missing or a
Deleted Customer. Body:

```bash
curl -X POST -H "Authorization: Bearer sk_live_xxx" -H "Content-Type: application/json" \
  -d '{
    "customerId": "cust_123",
    "jobDate": "2026-08-12",
    "amountCharged": 120,
    "tip": 20
  }' \
  "https://budget.example.com/api/v1/window-cleaning/jobs"
```

### `POST /api/v1/savings/goals/:id/contributions`

Requires `contributions:write`. Body:

```bash
curl -X POST -H "Authorization: Bearer sk_live_xxx" -H "Content-Type: application/json" \
  -d '{
    "amount": 100,
    "date": "2026-08-12",
    "description": "Monthly deposit"
  }' \
  "https://budget.example.com/api/v1/savings/goals/goal_123/contributions"
```

Returns `404` (`not_found`) if the goal id doesn't exist, and `409` (`conflict`) if the goal is
Archived. A contribution that brings the goal to its target marks the goal Completed.
