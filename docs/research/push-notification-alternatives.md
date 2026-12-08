# Push notification alternatives

Research date: 2026-12-07. All pricing pages were accessed on that date. Claims are cited inline
with a link to the source that owns them. Where only a secondary source or my own inference backs a
claim, it is marked **(secondary)** or **(inference)**.

---

## 1. TL;DR: ranked recommendation

1. **Standards-based Web Push (Push API + VAPID) sent from the SvelteKit servers with the `web-push`
   npm library, in a new `@sheppakai/shared/web-push` module.** It is free, needs no third-party
   account, targets each user's own devices (today every push goes to one shared topic), and the
   payload is end-to-end encrypted so the push service cannot read it
   ([RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.html)). The catch: iOS/iPadOS users must add
   each app to the Home Screen and tap a button to opt in
   ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). Use it for
   the per-user reminders and alerts (Synapse jobs, budget thresholds, invest price alerts).
2. **Keep ntfy for operator-only auth/security alerts, but close the open topic: add access-token
   support to `sendNtfy` and either reserve the topic on an ntfy.sh paid tier (from $5–6/month) or
   self-host ntfy on Fly.io with `auth-default-access: deny-all`.** Operator alerts must still arrive
   when an app is the thing being attacked, and must not depend on the operator having installed four
   PWAs. Today the topics are anonymous read/write on ntfy.sh
   ([ntfy config](https://docs.ntfy.sh/config/)).
3. **Pushover as the operator-alert channel if ntfy's iOS app proves unreliable.** It costs a
   one-time $4.99 per platform and includes 10,000 free messages a month
   ([Pushover pricing](https://pushover.net/pricing)). ntfy's own FAQ calls its iOS app "very bare
   bones and quite frankly a little buggy" ([ntfy FAQ](https://docs.ntfy.sh/faq/)).

Email through Brevo stays as is: it is the fallback channel Synapse already uses next to push.

---

## 2. Current state in this repo

### The shared sender

- `packages/shared/src/ntfy.ts`: `sendNtfy(url, message, { title, priority, tags, click, logger })`
  POSTs the message to an ntfy topic URL with `Title`, `Priority`, `Tags` and optional `Click`
  headers. It is best-effort (failures are logged and return `false`) and fails closed: a `.invalid`
  host skips the send. **It sends no `Authorization` header**, so it can only publish to topics that
  anyone may write to.
- `packages/shared/src/env.ts` (`AUTH_ALERTS_URL`): defaults to `https://auth-alerts.invalid`
  (RFC 6761), so an unset secret disables alerts.

### Env vars (one ntfy topic URL each)

| Env var               | App(s)                      | Defined in                                                       |
| --------------------- | --------------------------- | ---------------------------------------------------------------- |
| `AUTH_ALERTS_URL`     | budget, invest, mealplanner, synapse | `packages/shared/src/env.ts`                            |
| `BUDGET_ALERTS_URL`   | budget                      | `apps/budget/src/env.ts`                                         |
| `INVEST_ALERTS_URL`   | invest                      | `apps/invest/src/env.ts`                                         |
| `REMINDER_ALERTS_URL` | synapse (required)          | `apps/synapse/src/env.ts`, `apps/synapse/docs/ENVIRONMENT.md`    |

Note: the brief mentioned only `AUTH_ALERTS_URL` and `REMINDER_ALERTS_URL`; budget and invest each
also have their own alerts topic.

### What each app sends today

| App | Message | Trigger | Channel | Recipient |
| --- | --- | --- | --- | --- |
| all four | New user registered, passkey added, password reset requested/completed, passkeys not removed after reset (priority 5) | Better Auth hooks: `packages/shared/src/auth-config.ts`, `packages/shared/src/auth-audit-hooks.ts` | ntfy, `AUTH_ALERTS_URL` | Operator (whoever subscribes to the topic) |
| all four | Sign-in attempt by a non-allowlisted email (debounced, 5 min) | `createAllowlistBeforeHook`, `packages/shared/src/auth-allowlist.ts` | ntfy, `AUTH_ALERTS_URL` | Operator |
| all four | Admin user actions (role change, ban, remove…) | `packages/shared/src/admin-user-actions.ts`, wired in each app's `routes/(app)/admin/**/+page.server.ts` | ntfy, `AUTH_ALERTS_URL` | Operator |
| budget | Category near / over budget | Expense writes (`apps/budget/src/lib/server/db/writes/expenses.ts` → `apps/budget/src/lib/server/notifications/budget-threshold-alerts.ts`) | ntfy, `BUDGET_ALERTS_URL` | One shared topic, whichever user's expense crossed the line |
| invest | Fired price Alerts | Daily update cron (`.github/workflows/invest-daily-update.yml` → `apps/invest/src/routes/api/cron/daily-update/+server.ts` → `alertNotifier()` in `apps/invest/src/lib/server/notifications/index.ts`) | Brevo email **and** ntfy, `INVEST_ALERTS_URL` (push off while unset) | Email per user; push to one shared topic |
| synapse | Morning Digest (push only), Workout, Meditation, Visit Warning, Visit Today, Scheduled Visit, Planning and Logging Reminders (email + push); Tasks Due Today (email only) | Notifications cron every 30 min (`.github/workflows/synapse-notifications-cron.yml` → `apps/synapse/src/routes/api/cron/email-notifications/+server.ts` → `apps/synapse/src/lib/server/email/email-notifications.ts`) running each Notification Job through `runNotificationJob` (`apps/synapse/src/lib/server/notification-jobs/run-job.ts`) | Brevo email via `Notifier.email`, ntfy via `Notifier.push` → `productionNotifier` → `sendReminderAlerts` (`REMINDER_ALERTS_URL`) | Email to each recipient; **push to one shared topic for every recipient** |
| mealplanner | Auth alerts only | as above | ntfy, `AUTH_ALERTS_URL` | Operator |

Key observation: Synapse's runner knows the recipient (`deliver(notifier, recipient, message)` in
`run-job.ts`), but `Notifier.push(message: PushMessage)` in
`apps/synapse/src/lib/server/notification-jobs/notifier.ts` takes no recipient, so every user's
reminders and Morning Digest land on the same topic. Budget thresholds and invest price alerts work
the same way. That is fine with one user; it leaks with two.

### PWA / service worker status

| App | `src/service-worker/index.ts` | Manifest (`display`) | Notes |
| --- | --- | --- | --- |
| budget | yes (asset cache + wake screen) | `static/manifest.json` (`standalone`) | |
| mealplanner | yes (wake screen only) | `static/manifest.json` (`standalone`) | |
| synapse | yes (wake screen only) | `static/manifest.webmanifest` (`standalone`) | |
| invest | **no** | `static/manifest.json` (`standalone`) | Needs a service worker before it can receive Web Push. |

All four apps run on Fly.io with `auto_stop_machines = 'stop'` and `min_machines_running = 0`
(`apps/*/fly.toml`); sends happen from cron-woken requests (GitHub Actions) or user requests, so an
outbound push sender fits.

### CSP impact (`docs/CSP.md`)

- Sending (ntfy, Web Push, Pushover…) is a server-side `fetch` from Node and is not subject to the
  page's Content-Security-Policy **(inference: CSP governs resources loaded by documents and workers,
  not server code)**.
- Web Push needs no CSP change: `pushManager.subscribe()` talks to the browser's own push service,
  not through a page `fetch`, and the subscription is then posted to `'self'`. The service worker
  script is same-origin; synapse sets `worker-src 'self'` and the others inherit
  `default-src 'self'` (`docs/CSP.md`, canonical directive table). Notification icons must be
  same-origin or `https:`; `img-src` already allows both.
- Vendor SDK options (FCM, OneSignal) would load or call third-party hosts from the page and the
  service worker, so they would need `connect-src` (and, for a CDN-loaded SDK, `script-src`)
  additions against today's `'self'`-only script policy **(inference; exact hosts not verified)**.
- `Cross-Origin-Resource-Policy: same-origin` (`packages/shared/src/server-handle.ts`) does not
  affect push.

---

## 3. Comparison

Cost is for this repo's scale (a household: a handful of users and well under 100 pushes a day).

| Option | Cost | iOS / iPadOS | Android / desktop | Extra app per user | Per-user targeting | Privacy of message content | Effort to adopt |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Web Push + `web-push`** | Free | Yes, iOS/iPadOS 16.4+, Home Screen web app only | Yes (Chrome, Edge, Firefox, Safari on macOS 13+) | No (install PWA to Home Screen on iOS) | Yes, per subscription | E2E encrypted to the browser; push service sees metadata only | Medium: table, opt-in UI, SW handler, VAPID keys, invest SW |
| ntfy.sh, free (today) | Free | ntfy iOS app (self-described buggy) | ntfy Android app, web app | Yes (ntfy app) | Only via one topic per user | Readable by anyone with the topic name; cached 12 h by default | Done |
| ntfy.sh paid (reserved topics + token) | $5–6 / month (Supporter) and up | as above | as above | Yes | One reserved topic per user | Readable by ntfy.sh operator; topic access-controlled | Small: token header in `sendNtfy` |
| Self-hosted ntfy on Fly.io | ~$2.19/month for a 256 MB machine 24/7 + $0.15/GB volume | Needs `upstream-base-url` relay via ntfy.sh for instant delivery | as above | Yes | Per-user topics + ACLs | You hold the data; iOS relay sends only a "poll" stub | Medium: new Fly app, ACLs, backups |
| Pushover | $4.99 one-time per platform per user; 10,000 messages / month free | Native app | Native Android + desktop (browser) app | Yes | Yes (user keys, groups) | Readable by Pushover | Small |
| Gotify (self-hosted) | Fly machine cost | **No official iOS client** | Android app, web UI | Yes | Per app/client tokens | You hold the data | Medium |
| Apprise (fan-out) | Free (self-hosted Python) | Depends on target | Depends on target | Depends | Depends | Depends | Medium; Python, no Node library |
| Telegram bot | Free | Telegram app | Telegram apps | Yes (Telegram account) | Yes (chat id); user must message the bot first | Readable by Telegram (bot chats go via Telegram's servers) | Small |
| Discord / Slack webhooks | Free | Their apps | Their apps | Yes | No: one webhook = one channel | Readable by vendor and channel members | Small |
| Firebase Cloud Messaging | Free | Web via the same Home Screen limits; native app needs APNs | Yes | No (web) | Yes | Vendor SDK in page and SW | Medium-high: Firebase SDK, project, CSP |
| OneSignal | Free tier (web push 10,000 subscribers/send); Growth from $19/month | Same Home Screen limits for web | Yes | No (web) | Yes | Vendor holds subscriber data | Medium-high: vendor SDK, CSP |
| Email only (Brevo) | Free tier 300 emails/day **(Brevo marketing page)** | Any mail app | Any | No | Yes | Readable by Brevo and mail providers | None (already wired) |
| Bark (iOS) | Free, MIT | Native iOS only | No | Yes | Per device key | Optional encrypted payload | Small, but iOS-only |

---

## 4. Options in detail

### 4.1 Standards-based Web Push (Push API + VAPID) with `web-push`

**How it works.** The page's service worker calls `PushManager.subscribe()`; the resulting
`PushSubscription` "includes all the information that the application needs to send a push message:
an endpoint and the encryption key needed for sending data"
([MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)). The server POSTs an
encrypted message to the endpoint; the browser wakes the service worker, which shows a notification
via `showNotification()` (same source). The standards:

- **RFC 8030 (delivery protocol).** `TTL` is mandatory (§5.2); `Urgency` is `very-low`/`low`/
  `normal`/`high`, default `normal` (§5.3); a `Topic` replaces an outstanding message with the same
  topic, ≤ 32 base64url characters (§5.4); push services must accept bodies up to 4096 bytes (§7.2);
  an expired subscription returns **404** (§7.3)
  ([RFC 8030](https://www.rfc-editor.org/rfc/rfc8030.html)).
- **RFC 8291 (encryption).** Messages are "secured against inspection, modification, and forgery by
  a push service" using the `aes128gcm` content coding
  ([RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.html)).
- **RFC 8292 (VAPID).** The server identifies itself with a JWT whose `aud` is the push service
  origin, `exp` at most 24 h ahead, and `sub` a `mailto:` or `https:` contact, sent with the `vapid`
  auth scheme and `k=` public key ([RFC 8292](https://www.rfc-editor.org/rfc/rfc8292.html)).
- **W3C Push API** is a Working Draft dated 21 November 2026; it defines `expirationTime` and the
  `pushsubscriptionchange` event, fired with a null new subscription when one can no longer be used
  ([W3C Push API](https://www.w3.org/TR/push-api/)).

**`web-push` library.** Version 4.0.0, MPL-2.0, Node ≥ 16, four runtime dependencies
([package.json](https://raw.githubusercontent.com/web-push-libs/web-push/master/package.json)).
API: `generateVAPIDKeys()`, `setVapidDetails(subject, publicKey, privateKey)`,
`sendNotification(subscription, payload, { TTL, urgency, topic, timeout, … })`; default encoding
`aes128gcm`; default TTL four weeks; the promise rejects with an error exposing `statusCode`,
`headers` and `body`. The README warns that Apple may reject a localhost VAPID subject with
`403 BadJwtToken` ([web-push README](https://github.com/web-push-libs/web-push)).

**iOS / iPadOS.** Since iOS/iPadOS 16.4, "A web app that has been added to the Home Screen can
request permission to receive push notifications", only "in response to direct user interaction",
using the standard Push API, Notifications API and service workers, with no Apple Developer Program
membership ([WebKit blog, 16 Feb 2023](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
Apple's docs repeat this ("Home Screen web apps in iOS 16.4 or later and Webpages in Safari 16 for
macOS 13 or later") and add two rules that matter here:

- "Safari doesn't support invisible push notifications. … If you don't, Safari revokes the push
  notification permission for your site." Every push must show a notification.
- Status codes from Apple's push service include **410** "The device token has expired", 413
  "payload is too large" (over 4 KB), 429 "too many requests for the same destination"; allow
  `https://*.push.apple.com` outbound
  ([Apple developer docs](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)).

So treat **both 404 and 410** as "delete this subscription".

**Android / desktop.** `PushManager.subscribe` is Baseline "widely available … across browsers
since March 2023"; Chrome and Edge require `userVisibleOnly: true` and an `applicationServerKey`
([MDN subscribe](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe)). Firefox
applies a push quota; Chrome has none ([MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)).

**Cost and limits.** No vendor account and no fee. The limits are payload ≤ ~4 KB and push-service
rate limits (Apple's 429).

**Per-user targeting.** Native: one row per browser/device subscription, keyed to the user.

**Privacy.** The payload is encrypted end to end to the browser (RFC 8291); the push service
(Apple, Google, Mozilla) sees endpoint, size, timing and VAPID identity. MDN warns the endpoint "needs
to be kept secret" and that subscription handling must be protected against CSRF
([MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)).

**Fit with this repo.**

- Service workers already exist in three apps; SvelteKit auto-registers `src/service-worker/index.ts`
  and bundles it for production only, "not during development"
  ([SvelteKit docs](https://svelte.dev/docs/kit/service-workers)). Testing push therefore needs
  `build` + `preview` (or a deployed app). invest needs a new service worker.
- Storage: a `push_subscription` table per app (SQLite via Drizzle), respecting each app's column
  naming (synapse camelCase, others snake_case).
- Synapse's `Notifier` seam is the natural insertion point: add the recipient to `push()`.
- Downsides: on iOS each app is its own Home Screen install and its own opt-in (up to four), and a
  user who only uses the website in Safari gets nothing. Operator alerts would also depend on the
  operator's PWA install.

### 4.2 ntfy.sh, free (current setup)

- **Access model.** ntfy.sh runs open: "everyone can read and write to any topic"; private
  instances should set `auth-default-access: deny-all` ([ntfy config](https://docs.ntfy.sh/config/)).
  Without ACLs "the topic name is your password"; choose one that is "not easily guessable"
  ([ntfy FAQ](https://docs.ntfy.sh/faq/), [ntfy publish](https://docs.ntfy.sh/publish/)).
- **Retention.** "Messages are cached for the duration configured in `server.yml` (12h by
  default)" ([FAQ](https://docs.ntfy.sh/faq/)); cached messages are what `since=`/`poll=1` read
  ([config](https://docs.ntfy.sh/config/)).
- **Who sees content.** Server logs hold topic names and IPs, messages go through Firebase Cloud
  Messaging for Android, and the FAQ says: "If you don't trust me or your messages are sensitive, run
  your own server" ([FAQ](https://docs.ntfy.sh/faq/)).
- **Reliability.** Uptime is "Best effort" on "a single DigitalOcean droplet" with no redundancy
  ([FAQ](https://docs.ntfy.sh/faq/)). The iOS app is "very bare bones and quite frankly a little
  buggy" and development was paused (FAQ); known issues include the app not refreshing and
  notifications that stop arriving ([known issues](https://docs.ntfy.sh/known-issues/)).
- **Limits.** Messages over 4,096 bytes become attachments ([publish](https://docs.ntfy.sh/publish/));
  default server rate limit is a burst of 60 requests refilled one per 5 s per visitor
  ([config](https://docs.ntfy.sh/config/)).
- **Targeting.** Topic = audience. Per-user push means one topic per user stored somewhere.

### 4.3 ntfy.sh paid tiers

Pricing page ([ntfy.sh](https://ntfy.sh/#pricing), accessed 2026-12-07; each tier shows two monthly
prices, presumably monthly vs annual billing, which the page does not label clearly):

| Tier | Price / month | Messages / day | Emails / day | Reserved topics | Attachment |
| --- | --- | --- | --- | --- | --- |
| Supporter | $6 / $5 | 2,500 | 50 | 3 | 25 MB |
| Pro | $12 / $10 | 20,000 | 250 | 10 | 250 MB |
| Business | $25 / $20 | 50,000 | 500 | 50 | 1 GB |

Reserving a topic lets you "claim ownership over topics and define access to it"
([web app docs](https://docs.ntfy.sh/subscribe/web/)). Publishing to a protected topic needs basic
auth or an access token sent as `Authorization: Bearer tk_…`
([publish](https://docs.ntfy.sh/publish/)); tokens currently grant full account access, since
granular tokens are not implemented ([config](https://docs.ntfy.sh/config/)). Content is still
readable by the ntfy.sh operator. Supporter's 3 reserved topics would cover the operator topics
(auth, budget, invest/synapse) but not a topic per user per app.

### 4.4 Self-hosted ntfy (on Fly.io)

- Open source (Apache 2.0 / GPLv2, [FAQ](https://docs.ntfy.sh/faq/)). Lock down with
  `auth-default-access: deny-all`, per-user ACLs (`ntfy access`) and tokens (`ntfy token`)
  ([config](https://docs.ntfy.sh/config/)). Use `cache-file` (SQLite) on a volume for persistence.
- **iOS caveat.** Instant iOS delivery needs `upstream-base-url` (normally ntfy.sh), which forwards
  `poll_request` stubs to Firebase/APNs; without it delivery can "take hours". The relay carries the
  generic text "New message", and the phone fetches the real content from your server
  ([config](https://docs.ntfy.sh/config/)). `base-url` must match the iOS app's default server
  exactly ([known issues](https://docs.ntfy.sh/known-issues/)).
- ntfy also ships its own Web Push for its web app (VAPID keys, subscription SQLite file, 55/60-day
  expiry warnings) ([config](https://docs.ntfy.sh/config/)); on iOS that too needs 16.4 and a Home
  Screen install ([web app docs](https://docs.ntfy.sh/subscribe/web/)).
- **Cost.** A `shared-cpu-1x` 256 MB machine 24/7 is $2.19/month; volumes $0.15/GB/month; stopped
  machines are not billed for CPU/RAM ([Fly.io pricing](https://docs.fly.io/about/pricing)). ntfy
  must stay up to hold subscriber connections, so auto-stop does not fit **(inference)**.
- **Fit.** One more Fly app to run, update and back up. Code change in the repo is small (token
  header in `sendNtfy`).

### 4.5 Pushover

- $4.99 one-time per platform (iPhone/iPad, Android, Desktop), 30-day free trial; Teams $5/user/month
  ([pricing](https://pushover.net/pricing), accessed 2026-12-07).
- 10,000 messages/month free, shared across the account's applications; over the limit requests get
  `429`. Body 1,024 characters, title 250, supplementary `url` 512. Targets a user key, a group key,
  or up to 50 comma-separated user keys. Priorities -2..2; emergency (2) repeats until acknowledged
  (retry ≥ 30 s, expire ≤ 3 h). Endpoint `POST https://api.pushover.net/1/messages.json`
  ([API](https://pushover.net/api)).
- Native apps on all platforms; content readable by Pushover. Each person buys and installs the
  app. Good fit for operator alerts (emergency priority suits the "passkeys not removed" alert).

### 4.6 Gotify

Self-hosted, MIT, REST API to send and WebSocket to receive; clients are a web UI, CLI and an
Android app; the README lists no iOS client ([gotify/server](https://github.com/gotify/server)).
Applications send messages; clients receive ([docs](https://gotify.net/docs/)). No iOS support
rules it out for an iPhone household.

### 4.7 Apprise (fan-out)

One URL syntax for many services, including ntfy (`ntfy://`), Pushover (`pover://`), Telegram,
Discord, Gotify and Web Push via VAPID (`vapid://`); BSD-2-Clause; Python library/CLI, plus a
separate Apprise API project ([caronc/apprise](https://github.com/caronc/apprise)). There is no Node
library, so it would run as a sidecar service. It solves "many channels" but not storage or per-user
opt-in. Low value here: the shared package can already be the fan-out layer.

### 4.8 Telegram / Discord / Slack

- **Telegram bot.** Calls go to `https://api.telegram.org/bot<token>/METHOD_NAME`
  ([Bot API](https://core.telegram.org/bots/api)). "Bots can't start conversations with users. A user
  must either add them to a group or send them a message first"; Telegram's server handles all
  encryption for bots ([bots intro](https://core.telegram.org/bots)). Free; about 1 message/second per
  chat, 20/minute in groups ([FAQ](https://core.telegram.org/bots/faq)). Per-user targeting by chat
  id, but each user needs a Telegram account and a linking flow.
- **Discord webhook.** `POST /webhooks/{id}/{token}`, no auth beyond the token, content up to 2,000
  characters ([Discord docs](https://docs.discord.com/developers/resources/webhook)). One webhook =
  one channel, so no per-user targeting.
- **Slack incoming webhook.** URL is "specific to a single user and a single channel" and "contains a
  secret" ([Slack docs](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/)).
- All three: content readable by the vendor, separate app/account per user. Same "URL is the secret"
  model as ntfy.

### 4.9 Firebase Cloud Messaging (FCM)

FCM is listed as a no-cost product ([Firebase pricing](https://firebase.google.com/pricing)). Web
setup needs the Firebase JS SDK, a `firebase-messaging-sw.js` at the site root, a VAPID key from the
Firebase console, and registration via Firebase Installation IDs (`getToken()` is deprecated)
([FCM web client](https://firebase.google.com/docs/cloud-messaging/js/client)). On the web it rides
on the same Push API, so it inherits the iOS Home Screen requirement while adding a Google project,
an SDK in page and service worker, and CSP exceptions. No benefit over plain Web Push for a web-only
app.

### 4.10 OneSignal

Free plan; Growth from $19/month; web push free "Max 10,000 subscribers per send"; Growth web push
$0.004 per subscriber ([OneSignal pricing](https://onesignal.com/pricing), accessed 2026-12-07).
Like FCM, it wraps the Push API on the web, so iOS still needs Home Screen install, plus a vendor SDK
and vendor-held subscriber data. Overkill for a household.

### 4.11 Email only (Brevo)

Already wired in every app (`#lib/server/email`, Synapse `Notifier.email`). Brevo's pages state a free
plan of 300 emails/day and paid plans from $9/month **(from Brevo's own marketing pages, e.g.
[Brevo SMTP](https://www.brevo.com/free-smtp-server/); the [pricing page](https://www.brevo.com/pricing/)
did not render for verification)**. No install, per-user by nature, but not timely enough for a
Morning Digest or "workout now" nudge.

### 4.12 Others considered

- **UnifiedPush**: decentralised push where the user picks a distributor (ntfy is one), Android and
  Linux only ([unifiedpush.org](https://unifiedpush.org/)). Native-app oriented; not useful for PWAs.
- **Bark**: free MIT iOS app using APNs, self-hostable, optional encrypted payload
  ([Finb/Bark](https://github.com/Finb/Bark)). iOS-only, so only an option for operator alerts on an
  iPhone.

---

## 5. Security notes on the current ntfy setup

From ntfy's own docs, applied to what the code does:

1. **Topics are open for read and write.** ntfy.sh lets "everyone … read and write to any topic"
   ([config](https://docs.ntfy.sh/config/)); "the topic name is your password"
   ([FAQ](https://docs.ntfy.sh/faq/)). Each `*_ALERTS_URL` secret is therefore a bearer credential
   for both reading and publishing.
2. **Anyone with the URL can read the last 12 hours.** Messages are cached 12 h by default
   ([FAQ](https://docs.ntfy.sh/faq/)) and retrievable with `poll=1`/`since=`
   ([config](https://docs.ntfy.sh/config/)), so a leaked URL exposes recent history, not just future
   messages.
3. **Anyone with the URL can publish fake alerts**, including a `Click` URL that opens a browser
   ([publish](https://docs.ntfy.sh/publish/)): a phishing path ("Security alert: tap to review").
4. **`sendNtfy` cannot use protected topics.** It sends no `Authorization` header, so moving to a
   reserved topic or a `deny-all` server needs a code change (Bearer `tk_…` token, see
   [publish](https://docs.ntfy.sh/publish/)).
5. **Content sensitivity differs by topic.** Auth alerts name users by id, never by email
   (`apps/mealplanner/docs/ENVIRONMENT.md`). Synapse reminders and the Morning Digest carry personal
   content (agenda, visit names, bills due from budget, dinner, worship topic), and budget/invest
   alerts carry financial data. On ntfy.sh that content passes through the operator's server and,
   for Android, Firebase ([FAQ](https://docs.ntfy.sh/faq/)).
6. **One shared topic per app means no per-user isolation** (section 2): if a second household member
   subscribes to `REMINDER_ALERTS_URL`, they get everyone's reminders.
7. **Observations from local config (values deliberately not reproduced here):** the local
   `apps/synapse/.env` reminder topic is a human-readable, guessable name; the local auth topic is
   shared by budget, invest and synapse (one leak exposes all apps' auth alerts); and two local
   `.env` files use `http://` rather than `https://` for `AUTH_ALERTS_URL`. Worth confirming the Fly
   secrets use random names over HTTPS.
8. **Availability.** ntfy.sh is best-effort on one droplet ([FAQ](https://docs.ntfy.sh/faq/)). Alerts
   are best-effort in code too (failures logged, not retried), so an outage silently drops security
   alerts.

Good things already in place: fail-closed `.invalid` default, best-effort sending that never breaks
the triggering flow, debounced allowlist alerts, and user ids instead of emails.

---

## 6. Shared-module sketch (no implementation in the repo)

### 6.1 Option A: `@sheppakai/shared/web-push`

**Env vars** (validated in `packages/shared/src/env.ts` like `AUTH_ALERTS_URL`):

| Var | Where | Notes |
| --- | --- | --- |
| `PUBLIC_VAPID_KEY` | public env (sent to the browser as `applicationServerKey`) | base64url P-256 public key |
| `VAPID_PRIVATE_KEY` | Fly secret | Never rotate casually: existing subscriptions are bound to the key ([ntfy config](https://docs.ntfy.sh/config/) makes the same point) |
| `VAPID_SUBJECT` | Fly secret or config | `mailto:` or `https:`; not localhost (Apple `BadJwtToken`, [web-push README](https://github.com/web-push-libs/web-push)) |

Fail closed like ntfy: if the private key is unset, `send` logs and returns without sending.

**Table** (one per app, Drizzle; synapse camelCase columns, the others snake_case):

```
push_subscription
  id               text pk
  user_id          text not null  -> user.id ON DELETE CASCADE   (watch the Drizzle ADD COLUMN / onDelete trap)
  endpoint         text not null unique
  p256dh           text not null
  auth             text not null
  expiration_time  integer null       -- from PushSubscription.expirationTime
  user_agent       text null          -- or a user-chosen device label, for a "your devices" list
  created_at       integer not null
  last_success_at  integer null
  failure_count    integer not null default 0
```

**Module surface** (shape only):

```ts
// packages/shared/src/web-push.ts
type PushPayload = { title: string; body: string; url?: string; tag?: string };
type SendOptions = { ttlSeconds: number; urgency?: 'very-low' | 'low' | 'normal' | 'high'; topic?: string };

interface PushSubscriptionStore {               // each app implements with its own Drizzle table
  listForUser(userId: string): Promise<StoredSubscription[]>;
  upsert(userId: string, sub: PushSubscriptionJSON, userAgent?: string): Promise<void>;
  deleteByEndpoint(endpoint: string): Promise<void>;
  recordResult(endpoint: string, ok: boolean): Promise<void>;
}

function createWebPush(deps: { vapid: VapidConfig; store: PushSubscriptionStore; logger: Logger }): {
  sendToUser(userId: string, payload: PushPayload, opts: SendOptions): Promise<{ sent: number; removed: number; failed: number }>;
  saveSubscription(userId: string, sub: unknown, userAgent?: string): Promise<void>; // zod-validated
  removeSubscription(userId: string, endpoint: string): Promise<void>;               // owner-scoped
};
```

**Send rules:**

- Payload JSON ≤ ~3 KB (push services must accept 4096 bytes, [RFC 8030 §7.2](https://www.rfc-editor.org/rfc/rfc8030.html);
  Apple rejects over 4 KB). Always set `TTL` (mandatory per RFC 8030 §5.2): e.g. a few hours for the
  Morning Digest, an hour for a "workout now" reminder, longer for security. Use `topic` to collapse
  repeats (e.g. `morning-digest`).
- Response handling on the `web-push` error's `statusCode`:
  - **404 or 410** → delete the subscription (RFC 8030 §7.3 says 404; Apple documents 410).
  - **413** → log; payload builder bug.
  - **429** → log, honour `Retry-After` if present, let the next cron retry.
  - **400 / 403** → log as configuration error (VAPID mismatch, bad JWT); do not delete.
  - **5xx / network** → increment `failure_count`; optionally prune after N consecutive failures.
- Send to all of a user's subscriptions in parallel; a user with zero subscriptions returns `sent: 0`
  so callers can fall back to email.

**Client side (per app):**

- A "Enable notifications on this device" button (must be a user gesture for iOS,
  [Apple docs](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)),
  which calls `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` and saves the
  result. Per repo rules, save through a hidden superForm's `submit()` (or a form action with the
  subscription JSON in a hidden input); session-authenticated, CSRF-protected by SvelteKit's origin
  check ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) flags CSRF here).
- On iOS in Safari (not standalone), show "Add to Home Screen first" instead of the button.
- Service worker additions (shared helper, like `createWakeScreenHandler`):
  `push` → always `showNotification` (Safari revokes permission otherwise); `notificationclick` →
  focus/open a **same-origin** URL only; `pushsubscriptionchange` → re-subscribe and POST to a small
  authenticated API route (a service worker cannot drive a form; this needs an exception like the
  existing drag-and-drop ones in CLAUDE.md).
- invest: add `src/service-worker/index.ts`.

**Wiring:**

- Synapse: change `Notifier.push` to take the recipient (`push(recipient, message)`), and
  `productionNotifier.push` calls `webPush.sendToUser(recipient.id, …)`. The notification log and
  dedupe stay as they are. The existing `click` field maps to `url`.
- Budget threshold alerts and invest price alerts: send to the user whose data fired the alert (or to
  every household member, which is a product decision; see section 7).

### 6.2 Option B: harden ntfy for operator alerts (`@sheppakai/shared/ntfy`)

- Add `token?: string` to `NtfyOptions` → `Authorization: Bearer tk_…`
  ([publish](https://docs.ntfy.sh/publish/)). New env `NTFY_TOKEN` (Fly secret), shared default
  "unset = no header" for backwards compatibility.
- Either reserve the topics on ntfy.sh (Supporter: 3 reserved topics) or self-host with
  `auth-default-access: deny-all`, one publish-only user for the apps and one read-only user per
  subscriber ([config](https://docs.ntfy.sh/config/)).
- Reject `http://` URLs in the env schema (`z.url()` → require `https:`).
- Keep alert text free of personal content (ids only), which is already the rule for auth alerts.
- Optional: a `Channel` interface (`send(recipient | 'operator', payload)`) with `webPush`, `ntfy`
  and `email` implementations, so jobs pick channels by policy and tests keep using a fake.

---

## 7. Open questions for the user

1. **Who receives what?** Are operator/security alerts a separate channel from user reminders (my
   recommendation), or should everything move to Web Push? Should budget threshold alerts go to the
   spender, to every household member, or to the operator only?
2. **Is the iOS Home Screen requirement acceptable?** Every iPhone/iPad user must add each app (up to
   four) to the Home Screen and opt in per app and per device. Will the household actually do that,
   or is one ntfy/Pushover app easier for them?
3. **How sensitive is reminder content?** Are you comfortable with Synapse's agenda, visits, bills
   and budget figures passing through ntfy.sh (readable by the operator and by anyone with the topic
   URL), or is end-to-end encryption (Web Push) a requirement?
4. **Paid or self-hosted for ntfy?** $5–6/month for reserved topics on ntfy.sh, vs ~$2–3/month plus
   upkeep for a self-hosted Fly app, vs Pushover's one-time $4.99 per platform.
5. **One VAPID key pair per app or one shared?** Per app is simpler to reason about (each origin is
   separate anyway); shared means one secret to manage.
6. **Fallback policy:** when a user has no push subscription (or all were 404/410-pruned), fall back
   to email automatically, or stay silent?
7. **Should invest get a service worker** (needed for Web Push) and the wake-screen handler the other
   apps have?
8. **Migration:** run ntfy and Web Push side by side for a period, or switch per app? Which app goes
   first (Synapse has the richest seam)?
9. **Device management UI:** do users need a "your devices" list with per-device removal, or is a
   single on/off toggle enough?
10. **Quiet hours / priority:** do any alerts need to bypass quiet hours or repeat until acknowledged
    (Pushover emergency priority), e.g. "passkeys not removed after reset"?

---

## 8. Sources

All accessed 2026-12-07.

Specs and platform docs

- RFC 8030, Generic Event Delivery Using HTTP Push: https://www.rfc-editor.org/rfc/rfc8030.html
- RFC 8291, Message Encryption for Web Push: https://www.rfc-editor.org/rfc/rfc8291.html
- RFC 8292, VAPID: https://www.rfc-editor.org/rfc/rfc8292.html
- W3C Push API (Working Draft, 21 Nov 2026): https://www.w3.org/TR/push-api/
- MDN, Push API: https://developer.mozilla.org/en-US/docs/Web/API/Push_API
- MDN, PushManager.subscribe(): https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe
- WebKit blog, Web Push for Web Apps on iOS and iPadOS (16 Feb 2023): https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Apple, Sending web push notifications in web apps and browsers: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
- SvelteKit, Service workers: https://svelte.dev/docs/kit/service-workers

Libraries

- web-push README: https://github.com/web-push-libs/web-push
- web-push package.json: https://raw.githubusercontent.com/web-push-libs/web-push/master/package.json
- Apprise: https://github.com/caronc/apprise
- Gotify server: https://github.com/gotify/server and https://gotify.net/docs/
- Bark: https://github.com/Finb/Bark
- UnifiedPush: https://unifiedpush.org/

ntfy

- Pricing: https://ntfy.sh/#pricing
- Server configuration (access control, tokens, iOS upstream, web push, rate limits, cache): https://docs.ntfy.sh/config/
- Publishing (topic as password, auth, limits, Click): https://docs.ntfy.sh/publish/
- FAQ (privacy, retention, reliability, iOS app): https://docs.ntfy.sh/faq/
- Web app (reservations, web push on iOS): https://docs.ntfy.sh/subscribe/web/
- Known issues: https://docs.ntfy.sh/known-issues/

Vendors

- Pushover pricing: https://pushover.net/pricing
- Pushover API: https://pushover.net/api
- Telegram Bot API: https://core.telegram.org/bots/api
- Telegram bots intro: https://core.telegram.org/bots
- Telegram bots FAQ: https://core.telegram.org/bots/faq
- Discord webhooks: https://docs.discord.com/developers/resources/webhook
- Slack incoming webhooks: https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/
- Firebase pricing: https://firebase.google.com/pricing
- FCM web client: https://firebase.google.com/docs/cloud-messaging/js/client
- OneSignal pricing: https://onesignal.com/pricing
- Fly.io pricing: https://docs.fly.io/about/pricing
- Brevo (free SMTP page; pricing page did not render): https://www.brevo.com/free-smtp-server/ and https://www.brevo.com/pricing/
