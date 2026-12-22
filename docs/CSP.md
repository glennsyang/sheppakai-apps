# Content-Security-Policy Strategy

Single source of truth for how CSP is configured across the four apps (`apps/budget`,
`apps/invest`, `apps/mealplanner`, `apps/synapse`).

## Strategy — SvelteKit `csp` nonce mode

All four apps configure CSP **only** through the `csp` option with `mode: 'nonce'` in each app's
`sveltekit({ ... })` call in `vite.config.ts`:

```js
sveltekit({
	csp: {
		mode: 'nonce',
		directives: {/* see table below */}
	}
});
```

SvelteKit generates a per-request nonce, injects it into every inline `<script>` / `<style>` it
emits during SSR, and sets the `Content-Security-Policy` response header itself. Sentry's
`sentryHandle()` (where used) reads the same nonce.

The server handle (`createServerHandle` in `packages/shared/src/server-handle.ts`, wired into each
app's `hooks.server.ts`) **must never set `Content-Security-Policy`** — doing so overrides the
nonce-bearing header SvelteKit emits. The other security headers (`X-Frame-Options`,
`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`,
`Cross-Origin-Resource-Policy`, HSTS, `X-Request-ID`) are set there.

### Cross-origin isolation headers

| Header                         | Value         | Why                                                                                                                                              |
| ------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Cross-Origin-Opener-Policy`   | `same-origin` | A window opened from another origin gets no `window.opener` handle on our pages, which blocks reverse tabnabbing and cross-window leaks.         |
| `Cross-Origin-Resource-Policy` | `same-origin` | Other origins can't load our responses (pages, `__data.json`, images) as no-cors subresources, so signed-in content can't be embedded elsewhere. |

Neither breaks anything the apps do today: there are no OAuth popups (sign-in is email, password and
passkeys, none of which use a cross-origin window), the apps never embed each other's resources, and
emails don't load images from the apps. Revisit both headers before adding a social-login popup or
serving assets to another origin.

> Historical note: `synapse` previously hand-built CSP in `hooks.server.ts` — a per-request nonce
> plus a `transformPageChunk` pass that rewrote every `<script>` tag, and a manually assembled
> header. That approach was replaced with SvelteKit's `csp` nonce mode. Do not reintroduce it.

## `script-src` — `'self'` only

No `unsafe-eval`, no `unsafe-inline`. The SvelteKit nonce covers SvelteKit's own inline scripts; the
app ships no other inline scripts.

- **`layerchart` (2.x) / `d3-scale` / `d3-shape` do not use `Function()` or `eval()`.** `budget`,
  `invest` and `synapse` render layerchart charts under `script-src 'self'` with no `unsafe-eval`.
  `mealplanner` has no charts at all (no `layerchart`/`d3-*` dependency) — its former
  `script-src 'unsafe-eval'` was stale copy-paste and was removed.
- **The `sveltekit-superforms` → `arktype` (`@ark/util`) CSP probe is expected to be blocked.** On
  first import it runs `new Function("return false")()` once; CSP blocks it (by design), the library
  catches the error and falls back to its jitless path for the session. The resulting console
  warning is benign. **Do not add `unsafe-eval` to silence it.**

## `style-src` — `unsafe-inline` retained

Chart libraries (`layerchart`) inject `<style>` elements at runtime _after_ SSR, where no nonce is
available; `bits-ui` and chart colour vars set runtime-computed CSS custom properties via
`style="…"` attributes that cannot be hashed ahead of time. So:

- `style-src-elem`: `'self' 'unsafe-inline'`
- `style-src-attr`: `'unsafe-inline'`

`budget`, `invest` and `synapse` split these two directives out explicitly; `mealplanner` uses a
single `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` — equivalent for our purposes.

## Pre-paint theme scripts

Each app runs a tiny inline `<script>` in `<head>` to set the theme/dark class before first paint.
SvelteKit's nonce mode only nonces the inline `<script>`/`<style>` **it** generates, so all four
apps put this script in `src/app.html` with `nonce="%sveltekit.nonce%"` — the only supported way to
nonce a hand-written script. `script-src` stays `'self'` + the per-request nonce.

The snippet mirrors `mode-watcher`'s `setInitialMode`, and every `<ModeWatcher>` gets
`disableHeadScriptInjection` so it doesn't inject its own un-nonced `{@html}` copy. If a
`defaultTheme`/`data-theme` is ever used, pass it to `<ModeWatcher>` too. The snippet must read the
same `localStorage` key as `<ModeWatcher>`:

- **`budget` / `invest` / `synapse`** — the default key, `mode-watcher-mode`.
- **`mealplanner`** — `color-scheme`, passed as `modeStorageKey`.

Passing `nonce` to `<ModeWatcher>` doesn't work: components can't read the request nonce.

## Canonical directive set

| directive                                   | baseline (all four)                                                     | extra (per app)                                                                 | why                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `default-src`                               | `'self'`                                                                | —                                                                               |                                                                                   |
| `script-src`                                | `'self'`                                                                | —                                                                               | nonce added automatically by `kit.csp`                                            |
| `style-src-elem` / `style-src`              | `'self' 'unsafe-inline'`                                                | `+ https://fonts.googleapis.com` (synapse, mealplanner)                         | runtime `<style>` injection; synapse + mealplanner load a Google Fonts stylesheet |
| `style-src-attr`                            | `'unsafe-inline'`                                                       | —                                                                               | runtime-computed CSS custom properties                                            |
| `img-src`                                   | `'self' data:`                                                          | —                                                                               |                                                                                   |
| `font-src`                                  | `'self'`                                                                | `+ https://fonts.gstatic.com` (synapse, mealplanner)                            | Google Fonts font files (synapse + mealplanner)                                   |
| `connect-src`                               | `'self'`, `https://*.ingest.us.sentry.io`, `https://*.ingest.sentry.io` | `+ https://nominatim.openstreetmap.org`, `https://api.open-meteo.com` (synapse) | Sentry client transport; synapse geocoding + weather                              |
| `frame-ancestors`                           | `'none'`                                                                | —                                                                               |                                                                                   |
| `object-src`                                | `'none'`                                                                | —                                                                               |                                                                                   |
| `base-uri`                                  | `'self'`                                                                | —                                                                               |                                                                                   |
| `form-action`                               | `'self'`                                                                | —                                                                               | does not fall back to `default-src`, so it must be set                            |
| `manifest-src` / `worker-src` / `frame-src` | _(not set — fall back to `default-src`)_                                | `'self'` / `'self'` / `'none'` (synapse)                                        | the other apps may adopt later — non-blocking                                     |

### Per-app `connect-src`

| app           | `connect-src`                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `synapse`     | `'self'` · Sentry ingest · `https://nominatim.openstreetmap.org` · `https://api.open-meteo.com` |
| `budget`      | `'self'` · Sentry ingest                                                                        |
| `invest`      | `'self'` · Sentry ingest                                                                        |
| `mealplanner` | `'self'` · Sentry ingest                                                                        |

"Sentry ingest" = `https://*.ingest.us.sentry.io` and `https://*.ingest.sentry.io`.

## Changing CSP

1. Update the `csp` option in `apps/<app>/vite.config.ts` for the affected app(s).
2. Update the table above so this file stays the single source of truth.
3. Verify with `pnpm --filter <app> build && pnpm --filter <app> preview`: load an authenticated
   page (a chart page where the app has charts), confirm the `Content-Security-Policy` response
   header carries a fresh `'nonce-…'` in `script-src`, and confirm the browser console shows **no**
   CSP violations.
