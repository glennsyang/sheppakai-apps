/**
 * Service worker handlers for Push Notifications (ADR 0001), imported by each app's
 * `src/service-worker`. `push` shows what the Push Sender (./web-push) sent; tapping the
 * notification focuses a window already on its URL, reuses another open window of the app,
 * or opens a new one.
 *
 * Typed structurally (like ./wake-screen) so this package needs no WebWorker lib.
 */

import { isRecord } from './guards';

interface NotificationOptionsLike {
	body?: string;
	icon?: string;
	badge?: string;
	tag?: string;
	data?: unknown;
}

interface WindowClientLike {
	url: string;
	focus(): Promise<unknown>;
	navigate(url: string): Promise<unknown>;
}

/** The parts of the service worker global these handlers use. */
export interface PushServiceWorkerScope {
	location: { origin: string };
	registration: {
		showNotification(title: string, options?: NotificationOptionsLike): Promise<void>;
	};
	clients: {
		matchAll(options: {
			type: 'window';
			includeUncontrolled: boolean;
		}): Promise<readonly WindowClientLike[]>;
		openWindow(url: string): Promise<unknown>;
	};
}

interface PushEventLike {
	data: { json(): unknown } | null;
	waitUntil(promise: Promise<unknown>): void;
}

interface NotificationClickEventLike {
	notification: { data: unknown; close(): void };
	waitUntil(promise: Promise<unknown>): void;
}

interface PushHandlerOptions {
	/** Title used when a push arrives without one (or with an unreadable payload). */
	appName: string;
	/** Same-origin path of the notification icon, e.g. `/icons/icon-192.png`. */
	icon: string;
}

function readPayload(event: PushEventLike): Record<string, unknown> {
	try {
		const value = event.data?.json();
		return isRecord(value) ? value : {};
	} catch {
		return {};
	}
}

const text = (value: unknown): string | undefined =>
	typeof value === 'string' && value.length > 0 ? value : undefined;

/** Resolves the tap URL against the app's origin; anything off-origin falls back to `/`. */
function targetUrl(data: unknown, origin: string): string {
	const raw = isRecord(data) ? data.url : undefined;
	try {
		const url = new URL(text(raw) ?? '/', origin);
		return url.origin === origin ? url.href : new URL('/', origin).href;
	} catch {
		return new URL('/', origin).href;
	}
}

export function createPushHandlers(scope: PushServiceWorkerScope, options: PushHandlerOptions) {
	const { origin } = scope.location;

	async function openOrFocus(url: string): Promise<unknown> {
		const windows = await scope.clients.matchAll({ type: 'window', includeUncontrolled: true });
		const onUrl = windows.find((client) => client.url === url);
		if (onUrl) return onUrl.focus();

		const appWindow = windows.find((client) => client.url.startsWith(origin));
		if (appWindow) {
			try {
				await appWindow.navigate(url);
				return await appWindow.focus();
			} catch {
				// `navigate` only works on windows this worker controls; open a fresh one.
			}
		}
		return scope.clients.openWindow(url);
	}

	return {
		onPush(event: PushEventLike): void {
			const payload = readPayload(event);
			event.waitUntil(
				scope.registration.showNotification(text(payload.title) ?? options.appName, {
					body: text(payload.body),
					icon: options.icon,
					tag: text(payload.tag),
					data: { url: targetUrl(payload, origin) }
				})
			);
		},

		onNotificationClick(event: NotificationClickEventLike): void {
			event.notification.close();
			event.waitUntil(openOrFocus(targetUrl(event.notification.data, origin)));
		}
	};
}
