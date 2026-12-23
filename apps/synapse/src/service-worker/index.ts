import { self as serviceWorker } from '$app/service-worker';
import { createPushHandlers } from '@sheppakai/shared/push-service-worker';
import { createWakeScreenHandler } from '@sheppakai/shared/wake-screen';

const handleWakeScreen = createWakeScreenHandler('Synapse');
const push = createPushHandlers(serviceWorker, { appName: 'Synapse', icon: '/icons/icon-192.png' });

serviceWorker.addEventListener('install', () => {
	void serviceWorker.skipWaiting();
});

serviceWorker.addEventListener('activate', (event) => {
	event.waitUntil(serviceWorker.clients.claim());
});

serviceWorker.addEventListener('fetch', (event) => {
	handleWakeScreen(event, serviceWorker.location.origin);
});

serviceWorker.addEventListener('push', (event) => push.onPush(event));
serviceWorker.addEventListener('notificationclick', (event) => push.onNotificationClick(event));
