import type { RequestEvent } from '@sveltejs/kit';
import { RetryAfterRateLimiter } from 'sveltekit-rate-limiter/server';
import type { Rate, RateLimiterPlugin } from 'sveltekit-rate-limiter/server';
import { message } from 'sveltekit-superforms/server';
import type { SuperValidated } from 'sveltekit-superforms/server';

type MessageOptions = NonNullable<Parameters<typeof message>[2]>;

/**
 * Call once per route at module scope, so a burst on one action never locks out another. Needs
 * fly.toml's `ADDRESS_HEADER`; without it every request shares one bucket.
 */
export function createAuthRateLimiter(): RetryAfterRateLimiter {
	return new RetryAfterRateLimiter({
		IP: [15, 'm'],
		IPUA: [5, 'm']
	});
}

export function rateLimitedMessage<TForm extends Record<string, unknown>>(
	form: SuperValidated<TForm>,
	retryAfterSeconds: number
) {
	return message(
		form,
		{
			type: 'error',
			text: `Too many attempts. Please try again in ${retryAfterSeconds} seconds.`
		},
		{ status: 429 as MessageOptions['status'] }
	);
}

class UserIdRateLimiter implements RateLimiterPlugin<{ userId: string }> {
	readonly rate: Rate | Rate[];

	constructor(rate: Rate | Rate[]) {
		this.rate = rate;
	}

	hash(_: RequestEvent, extraData: { userId: string }) {
		return extraData.userId;
	}
}

/** Call once per route at module scope. */
export function createUserRateLimiter(
	rate: Rate | Rate[]
): RetryAfterRateLimiter<{ userId: string }> {
	return new RetryAfterRateLimiter<{ userId: string }>({
		plugins: [new UserIdRateLimiter(rate)]
	});
}
