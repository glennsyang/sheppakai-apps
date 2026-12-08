// Browser-only helpers for the Profile page's Push Notifications section (ADR 0001). The page
// reads this device's state, subscribes through the Push API, then posts the subscription to
// the `subscribePush` action (./push-actions) through a hidden superForm. `./push-device.svelte`
// wires these into the state each app's section renders.

/** What the Profile page shows for this device. */
export type PushSupport = 'supported' | 'unsupported' | 'needs-home-screen';

export interface PushEnvironment {
	userAgent: string;
	maxTouchPoints: number;
	/** Running as an installed (Home Screen) app. */
	standalone: boolean;
	hasServiceWorker: boolean;
	hasPushManager: boolean;
	hasNotification: boolean;
}

function isIos({ userAgent, maxTouchPoints }: PushEnvironment): boolean {
	// iPadOS Safari reports a Mac user agent; a touch screen gives it away.
	return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/** iOS (16.4+) only offers Web Push to apps added to the Home Screen, never to a Safari tab. */
export function detectPushSupport(env: PushEnvironment): PushSupport {
	if (isIos(env) && !env.standalone) return 'needs-home-screen';
	return env.hasServiceWorker && env.hasPushManager && env.hasNotification
		? 'supported'
		: 'unsupported';
}

/**
 * Where the browser check stands: `loading` until it runs (so the server render doesn't flash
 * a state), `blocked` once the user denied the permission prompt (only browser settings can
 * undo it), `ready` when this device can subscribe.
 */
export type PushDeviceSupport =
	| 'loading'
	| 'unsupported'
	| 'needs-home-screen'
	| 'blocked'
	| 'ready';

/** What the Profile page's Push Notifications section shows for this device. */
export type PushDeviceState = Exclude<PushDeviceSupport, 'ready'> | 'off' | 'on';

/**
 * On only when this browser has a subscription the server also has: after the row was removed
 * elsewhere (sign-out, an expired endpoint), the device shows off and "Turn on" re-registers it.
 */
export function pushDeviceState(
	support: PushDeviceSupport,
	browserEndpoint: string | null,
	serverEndpoints: readonly string[]
): PushDeviceState {
	if (support !== 'ready') return support;
	return browserEndpoint && serverEndpoints.includes(browserEndpoint) ? 'on' : 'off';
}

export function currentPushSupport(): PushSupport {
	if (typeof window === 'undefined') return 'unsupported';
	return detectPushSupport({
		userAgent: navigator.userAgent,
		maxTouchPoints: navigator.maxTouchPoints ?? 0,
		standalone:
			Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
			(navigator as Navigator & { standalone?: boolean }).standalone === true,
		hasServiceWorker: 'serviceWorker' in navigator,
		hasPushManager: 'PushManager' in window,
		hasNotification: 'Notification' in window
	});
}

/**
 * This device's current push subscription, or `null`. Uses `getRegistration()` rather than
 * `ready`, which never settles when no service worker is registered.
 */
export async function getPushSubscription(): Promise<PushSubscription | null> {
	const registration = await navigator.serviceWorker.getRegistration();
	return (await registration?.pushManager.getSubscription()) ?? null;
}

/** The fields `subscribePush` expects. */
export interface PushSubscriptionFields {
	endpoint: string;
	p256dh: string;
	auth: string;
}

function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
	const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4))
		.replace(/-/g, '+')
		.replace(/_/g, '/');
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

export class PushPermissionDeniedError extends Error {
	constructor() {
		super('Notifications are blocked for this site. Allow them in your browser settings.');
		this.name = 'PushPermissionDeniedError';
	}
}

/**
 * Asks for permission (must run from a tap) and subscribes this device with the app's VAPID
 * public key. Reuses an existing subscription.
 */
export async function subscribeThisDevice(vapidPublicKey: string): Promise<PushSubscriptionFields> {
	const permission = await Notification.requestPermission();
	if (permission !== 'granted') throw new PushPermissionDeniedError();

	const registration = await navigator.serviceWorker.ready;
	const subscription =
		(await registration.pushManager.getSubscription()) ??
		(await registration.pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: base64UrlToBytes(vapidPublicKey)
		}));

	const { endpoint, keys } = subscription.toJSON();
	if (!endpoint || !keys?.p256dh || !keys.auth) {
		throw new Error('The browser returned an incomplete push subscription.');
	}
	return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}
