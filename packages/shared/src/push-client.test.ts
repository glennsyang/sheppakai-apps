import { describe, expect, it } from 'vitest';

import { detectPushSupport, pushDeviceState, type PushEnvironment } from './push-client';

const IPHONE_UA =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP_UA =
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID_UA =
	'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

const capable: PushEnvironment = {
	userAgent: ANDROID_UA,
	maxTouchPoints: 5,
	standalone: false,
	hasServiceWorker: true,
	hasPushManager: true,
	hasNotification: true
};

describe('detectPushSupport', () => {
	it('is supported in an Android browser tab', () => {
		expect(detectPushSupport(capable)).toBe('supported');
	});

	it('asks for the Home Screen on an iPhone Safari tab', () => {
		const env = { ...capable, userAgent: IPHONE_UA, hasPushManager: false, hasNotification: false };
		expect(detectPushSupport(env)).toBe('needs-home-screen');
	});

	it('asks for the Home Screen on an iPad that reports a desktop user agent', () => {
		const env = { ...capable, userAgent: IPAD_DESKTOP_UA, hasPushManager: false };
		expect(detectPushSupport(env)).toBe('needs-home-screen');
	});

	it('is supported in an iPhone Home Screen app', () => {
		expect(detectPushSupport({ ...capable, userAgent: IPHONE_UA, standalone: true })).toBe(
			'supported'
		);
	});

	it('is unsupported in a Home Screen app on an iOS too old for Web Push', () => {
		const env = { ...capable, userAgent: IPHONE_UA, standalone: true, hasPushManager: false };
		expect(detectPushSupport(env)).toBe('unsupported');
	});

	it('is unsupported in a desktop browser without the Push API', () => {
		const env = { ...capable, userAgent: 'Mozilla/5.0 (X11; Linux)', maxTouchPoints: 0 };
		expect(detectPushSupport({ ...env, hasPushManager: false })).toBe('unsupported');
	});
});

describe('pushDeviceState', () => {
	const phone = 'https://push.example.com/phone';

	it('is on when this browser is subscribed and the server has its endpoint', () => {
		expect(pushDeviceState('ready', phone, [phone])).toBe('on');
	});

	it('is off when this browser is subscribed but the server dropped its endpoint', () => {
		expect(pushDeviceState('ready', phone, ['https://push.example.com/laptop'])).toBe('off');
	});

	it('is off when this browser has no subscription', () => {
		expect(pushDeviceState('ready', null, [phone])).toBe('off');
	});

	it.each(['loading', 'unsupported', 'needs-home-screen', 'blocked'] as const)(
		'shows %s until the device is ready, whatever the endpoints',
		(support) => {
			expect(pushDeviceState(support, phone, [phone])).toBe(support);
		}
	);
});
