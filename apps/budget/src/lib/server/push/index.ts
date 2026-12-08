import { BREVO_FROM_ADDRESS, VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY } from '$app/env/private';
import {
	createPushSender,
	createWebPushTransport,
	isPushConfigured,
	type VapidDetails
} from '@sheppakai/shared/web-push';

import { getDb } from '#lib/server/db/index.js';
import { logger } from '#lib/server/logger.js';

import { createHouseholdPush, listHouseholdMemberIds } from './household';
import { createPushSubscriptionStore } from './subscription-store';

const vapid: VapidDetails = {
	publicKey: VAPID_PUBLIC_KEY ?? '',
	privateKey: VAPID_PRIVATE_KEY ?? '',
	subject: `mailto:${BREVO_FROM_ADDRESS}`
};

/** The key the Profile page subscribes with, or `null` when push is off (section hidden). */
export const vapidPublicKey = isPushConfigured(vapid) ? vapid.publicKey : null;

export const pushSubscriptions = createPushSubscriptionStore(getDb);

export const pushSender = createPushSender({
	vapid,
	store: pushSubscriptions,
	transport: createWebPushTransport(),
	logger
});

/** Budget threshold alerts: one push to every Household member's devices. */
export const householdPush = createHouseholdPush({
	sender: pushSender,
	listMemberIds: () => listHouseholdMemberIds(getDb()),
	logger
});
