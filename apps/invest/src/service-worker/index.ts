// Invest's service worker holds the Push Notification handlers (issue #514) and the shared
// "Waking up…" screen (issue #526). The wake screen is its only fetch handling: there is still no
// asset caching, so pages always load from the network.
import { self } from '$app/service-worker';
import { createPushHandlers } from '@sheppakai/shared/push-service-worker';
import { createWakeScreenHandler } from '@sheppakai/shared/wake-screen';

const handleWakeScreen = createWakeScreenHandler('Invest');
const push = createPushHandlers(self, { appName: 'Invest', icon: '/icons/icon-192.png' });

// Take over at once: there is no cache to keep consistent with an older worker.
self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Show a "waking up" page when a navigation stalls on a Fly cold start.
self.addEventListener('fetch', (event) => {
	handleWakeScreen(event, self.location.origin);
});

// Show the push, and open Invest on its URL (the Fired Alert's Security) when tapped.
self.addEventListener('push', (event) => push.onPush(event));
self.addEventListener('notificationclick', (event) => push.onNotificationClick(event));
