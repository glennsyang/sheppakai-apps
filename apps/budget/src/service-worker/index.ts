// Budget's service worker holds the Push Notification handlers and the shared "Waking up…" screen.
// No asset caching (issue #527): pages and assets always load from the network.
import { self } from '$app/service-worker';
import { createPushHandlers } from '@sheppakai/shared/push-service-worker';
import { createWakeScreenHandler } from '@sheppakai/shared/wake-screen';

const handleWakeScreen = createWakeScreenHandler('Budget');
const push = createPushHandlers(self, { appName: 'Budget', icon: '/icons/icon-192.png' });

self.addEventListener('install', () => void self.skipWaiting());

// This worker owns no caches. Delete the `cache-<version>` caches the old caching worker left
// behind (issue #527); anything else in Cache Storage is left alone.
self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key.startsWith('cache-')).map((key) => caches.delete(key)))
			)
			.then(() => self.clients.claim())
	);
});

// Show a "waking up" page when a navigation stalls on a Fly cold start.
self.addEventListener('fetch', (event) => {
	handleWakeScreen(event, self.location.origin);
});

// Push Notifications: show the push, and open Budget on its URL (the alert's Category) when tapped.
self.addEventListener('push', (event) => push.onPush(event));
self.addEventListener('notificationclick', (event) => push.onNotificationClick(event));
