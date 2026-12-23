# Synapse

Synapse is a full-stack personal productivity app built to showcase product thinking, modern web
engineering, and polished user experience.

## What It Is

Synapse brings together daily planning and personal tracking in one place. The app is designed for
people who want a focused space to write, organize, and reflect without juggling multiple tools.

## Features

- Invite-only sign-in with a password or passkey
- Daily journaling with rich entry details
- Kanban-style task management with priorities and due dates
- Fitness and nutrition tracking with progress visuals, and AI calorie estimates from a photo or
  description
- Meditation routine planning and session logging
- Family worship planning: a topic queue, planned weeks and logged sessions
- Visit tracking with reminders and relationship recency cues
- Email and push reminders, plus an optional morning digest that pulls tonight's dinner from Meal
  Planner and upcoming bills from Budget
- Scoped API keys for a JSON API (see [API.md](./docs/API.md))
- Installable PWA, responsive on desktop and mobile

## Tech Stack

### Frontend

- SvelteKit
- Svelte 5 (runes)
- Tailwind CSS v4
- shadcn-svelte
- Superforms + Zod
- TanStack Table
- LayerChart + D3

### Backend

- Better Auth
- Drizzle ORM
- SQLite (better-sqlite3)
- Brevo (email) and Web Push
- Gemini or Claude for calorie estimates

### Tooling

- TypeScript
- Vitest and Playwright
- oxlint
- oxfmt
- lint-staged
- Lefthook

## Why This Project

Synapse demonstrates:

- End-to-end product development from idea to production-ready implementation
- Strong TypeScript-first architecture across frontend and backend
- Real-world data modeling and form validation patterns
- Reusable component-driven UI development
- Testability and maintainability practices in a growing codebase

## Running Locally

1. From the repo root, run `pnpm install`.
2. From `apps/synapse`, run `cp .env.example .env` and fill in the values. See
   [ENVIRONMENT.md](./docs/ENVIRONMENT.md).
3. Run `pnpm db:migrate`.
4. Run `pnpm dev`, then open http://localhost:5173.

## Status

This is an active side project and portfolio application. Ongoing improvements focus on UX polish,
performance, and feature depth.
