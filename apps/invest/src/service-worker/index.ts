import { self } from '$app/service-worker';
import { createPushHandlers } from '@sheppakai/shared/push-service-worker';
import { createWakeScreenHandler } from '@sheppakai/shared/wake-screen';

const handleWakeScreen = createWakeScreenHandler('Invest');
const push = createPushHandlers(self, { appName: 'Invest', icon: '/icons/icon-192.png' });

// Take over at once: there is no cache to keep consistent with an older worker.
self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
	handleWakeScreen(event, self.location.origin);
});

self.addEventListener('push', (event) => push.onPush(event));
self.addEventListener('notificationclick', (event) => push.onNotificationClick(event));
