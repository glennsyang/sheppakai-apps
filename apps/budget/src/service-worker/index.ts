import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import { createPushHandlers } from '@sheppakai/shared/push-service-worker';
import { createWakeScreenHandler } from '@sheppakai/shared/wake-screen';

const handleWakeScreen = createWakeScreenHandler('Budget');
const push = createPushHandlers(self, { appName: 'Budget', icon: '/icons/icon-192.png' });

const CACHE = `cache-${version}`;
// Manifest paths are relative to the base path (unset here), so prefix `/` to match `url.pathname`.
const ASSETS = [...immutable, ...assets].map(({ path }) => `/${path}`);

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(ASSETS))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
			)
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;

	const url = new URL(event.request.url);

	// Only handle same-origin requests
	if (url.origin !== self.location.origin) return;

	// Skip API routes — always go to the network
	if (url.pathname.startsWith('/api/')) return;

	// Cache-first for precached static assets
	if (ASSETS.includes(url.pathname)) {
		event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request)));
		return;
	}

	// Show a "waking up" page when a navigation stalls on a Fly cold start.
	if (handleWakeScreen(event, self.location.origin)) return;

	// Network-first for navigation and everything else
	event.respondWith(
		fetch(event.request).catch(() =>
			caches
				.match(event.request)
				.then((cached) => cached ?? new Response('You are offline.', { status: 503 }))
		)
	);
});

// Push Notifications: show the push, and open Budget on its URL (the alert's Category) when tapped.
self.addEventListener('push', (event) => push.onPush(event));
self.addEventListener('notificationclick', (event) => push.onNotificationClick(event));
