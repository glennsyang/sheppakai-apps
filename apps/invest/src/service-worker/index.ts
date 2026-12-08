// Invest's service worker holds only the Push Notification handlers: no asset caching, so the
// app always loads fresh from the network (ADR 0001).
import { self } from '$app/service-worker';
import { createPushHandlers } from '@sheppakai/shared/push-service-worker';

const push = createPushHandlers(self, { appName: 'Invest', icon: '/icons/icon-192.png' });

// Take over at once: there is no cache to keep consistent with an older worker.
self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Show the push, and open Invest on its URL (the Fired Alert's Security) when tapped.
self.addEventListener('push', (event) => push.onPush(event));
self.addEventListener('notificationclick', (event) => push.onNotificationClick(event));
