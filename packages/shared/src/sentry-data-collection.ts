import type * as Sentry from '@sentry/sveltekit';

import { redactSensitivePath } from './sensitive-path';

type SentryOptions = NonNullable<Parameters<typeof Sentry.init>[0]>;
type DataCollection = NonNullable<SentryOptions['dataCollection']>;
type BeforeSend = NonNullable<SentryOptions['beforeSend']>;
type BeforeSendSpan = NonNullable<SentryOptions['beforeSendSpan']>;

const piiHeaderDenylist = ['forwarded', '-ip', 'remote-', 'via', '-user'];

// Unset, `dataCollection` collects everything, including the auth session cookie.
export const sentryDataCollection: DataCollection = {
	userInfo: false,
	cookies: false,
	httpHeaders: {
		request: { deny: piiHeaderDenylist },
		response: { deny: piiHeaderDenylist }
	},
	httpBodies: [],
	urlQueryParams: { deny: piiHeaderDenylist },
	genAI: { inputs: false, outputs: false },
	databaseQueryData: false,
	graphQL: { document: false, variables: false }
};

// dataCollection filters `?token=` but not path segments, where reset-password tokens are.
// Server-only.
export const scrubSensitivePathsFromEvent: BeforeSend = (event) => {
	if (event.transaction) event.transaction = redactSensitivePath(event.transaction);
	if (event.request?.url) event.request.url = redactSensitivePath(event.request.url);
	return event;
};

export const scrubSensitivePathsFromSpan: BeforeSendSpan = (span) => {
	span.name = redactSensitivePath(span.name);
	for (const [key, value] of Object.entries(span.attributes)) {
		if (typeof value === 'string') span.attributes[key] = redactSensitivePath(value);
	}
	return span;
};
