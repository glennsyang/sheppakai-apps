# Web Push for users, ntfy for Operator Alerts

User-facing messages (Synapse reminders and Morning Digest, Budget threshold alerts, Invest Fired
Alerts) are sent as Push Notifications over standard Web Push (VAPID, the `web-push` library) from
each app, to every device where that user turned notifications on. Operator Alerts stay on one
ntfy.sh topic. Before this, every message went to shared ntfy topics, so with more than one user
everyone saw everyone else's reminders, budget figures and price alerts. ntfy has no per-user
targeting short of a topic per person, while Web Push is free and targets one subscription per
device.

## Considered Options

- **Everything on ntfy, one topic per user**: each person installs the ntfy app and manages topic
  names; topics on free ntfy.sh can be read and written by anyone who knows the name.
- **Pushover / Firebase / OneSignal**: per-user and reliable, but a paid app per platform or a
  third-party SDK in the page and service worker (CSP changes, vendor account).
- **Paid reserved ntfy topic or self-hosted ntfy for Operator Alerts**: rejected on cost; the
  Operator Alert topic is a long random name over HTTPS instead, accepting that anyone who learns
  it can read or post to it.

## Consequences

- On iPhone and iPad (iOS 16.4+), a user must add each app to the Home Screen before turning
  notifications on. Android and desktop work from the browser tab or an installed PWA.
- Each app needs a service worker that handles `push` and `notificationclick` (Invest has none yet)
  and its own VAPID key pair.
- Message content passes through the browser vendor's push service encrypted; this was accepted.
