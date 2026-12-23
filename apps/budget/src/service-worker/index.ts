import { self } from '$app/service-worker';
import { createPushHandlers } from '@sheppakai/shared/push-service-worker';
import { createWakeScreenHandler } from '@sheppakai/shared/wake-screen';

const handleWakeScreen = createWakeScreenHandler('Budget');
const push = createPushHandlers(self, { appName: 'Budget', icon: '/icons/icon-192.png' });

self.addEventListener('install', () => void self.skipWaiting());

// This worker owns no caches; delete the ones an earlier caching worker left behind.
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

self.addEventListener('fetch', (event) => {
	handleWakeScreen(event, self.location.origin);
});

self.addEventListener('push', (event) => push.onPush(event));
self.addEventListener('notificationclick', (event) => push.onNotificationClick(event));
