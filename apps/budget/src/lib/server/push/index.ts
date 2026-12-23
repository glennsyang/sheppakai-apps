import { BREVO_FROM_ADDRESS, VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY } from '$app/env/private';
import { createDrizzlePushSubscriptionStore, createPushSetup } from '@sheppakai/shared/web-push';

import { getDb } from '#lib/server/db/index.js';
import { pushSubscription } from '#lib/server/db/schema/index.js';
import { logger } from '#lib/server/logger.js';

import { createHouseholdPush, listHouseholdMemberIds } from './household';

export const { vapidPublicKey, pushSubscriptions, pushSender } = createPushSetup({
	publicKey: VAPID_PUBLIC_KEY,
	privateKey: VAPID_PRIVATE_KEY,
	contactEmail: BREVO_FROM_ADDRESS,
	store: createDrizzlePushSubscriptionStore(getDb, pushSubscription),
	logger
});

export const householdPush = createHouseholdPush({
	sender: pushSender,
	listMemberIds: () => listHouseholdMemberIds(getDb()),
	logger
});
