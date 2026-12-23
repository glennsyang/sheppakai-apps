import { createHash, timingSafeEqual } from 'node:crypto';

import * as Sentry from '@sentry/sveltekit';

import { parseBearerToken, type BearerTokenFailureReason } from './bearer-token';
import { MIN_CRON_SECRET_LENGTH } from './env';

type CronAuthFailureReason =
	| 'missing_secret'
	| 'blank_secret'
	| 'weak_secret'
	| BearerTokenFailureReason
	| 'token_mismatch';

type CronAuthResult = { authorized: true } | { authorized: false; reason: CronAuthFailureReason };

function validateCronSecret(
	secret: string | undefined
): { authorized: true; secret: string } | { authorized: false; reason: CronAuthFailureReason } {
	if (secret === undefined) {
		return { authorized: false, reason: 'missing_secret' };
	}

	if (secret.trim().length === 0) {
		return { authorized: false, reason: 'blank_secret' };
	}

	if (secret.length < MIN_CRON_SECRET_LENGTH) {
		return { authorized: false, reason: 'weak_secret' };
	}

	return { authorized: true, secret };
}

function constantTimeTokenMatch(providedToken: string, expectedToken: string): boolean {
	const providedHash = createHash('sha256').update(providedToken).digest();
	const expectedHash = createHash('sha256').update(expectedToken).digest();
	return timingSafeEqual(providedHash, expectedHash);
}

export function verifyCronAuthorization(
	header: string | null,
	configuredSecret: string | undefined
): CronAuthResult {
	const secretValidation = validateCronSecret(configuredSecret);
	if (!secretValidation.authorized) {
		return secretValidation;
	}

	const parsedHeader = parseBearerToken(header);
	if (!parsedHeader.token) {
		return { authorized: false, reason: parsedHeader.reason ?? 'malformed_header' };
	}

	if (!constantTimeTokenMatch(parsedHeader.token, secretValidation.secret)) {
		return { authorized: false, reason: 'token_mismatch' };
	}

	return { authorized: true };
}

export type CronMonitor = {
	slug: string;
	/**
	 * UTC unless a `plan` sets a time zone. Must match the `cron:` line in
	 * `.github/workflows/*-cron.yml`, unless a `plan` sets each call's schedule.
	 */
	schedule: string;
	/** Minutes a check-in may be late before Sentry reports a miss. */
	checkinMargin?: number;
	/** Minutes a run may stay in progress before Sentry marks it failed. */
	maxRuntime?: number;
};

type CronSchedule = { schedule?: string; timezone?: string };

/**
 * `skip` sends no check-in, unless `checkIn` asks for one `ok` (a slot whose work already ran).
 * Sentry upserts the monitor, so a changed schedule carries through.
 */
export type CronPlan =
	| { skip: true; result: unknown; checkIn?: CronSchedule }
	| ({ skip: false } & CronSchedule);

/** A 401 sends no check-in, so an unauthorized call surfaces as a missed run. */
export function createCronHandler(options: {
	/** A missing, blank or short secret fails closed. */
	secret: string | undefined;
	name: string;
	run: () => Promise<unknown>;
	plan?: (request: Request) => Promise<CronPlan>;
	monitor?: CronMonitor;
	logger: {
		info(message: string, meta?: unknown): void;
		warn(message: string, meta?: unknown): void;
		error(message: string, meta?: unknown): void;
	};
}): (event: { request: Request }) => Promise<Response> {
	const { secret, name, run, plan, monitor, logger } = options;

	const monitorConfig = ({ schedule = monitor?.schedule, timezone = 'Etc/UTC' }: CronSchedule) => {
		// Local runs must not pollute the monitors.
		if (!monitor || !schedule || process.env.NODE_ENV !== 'production') return undefined;
		return {
			slug: monitor.slug,
			config: {
				schedule: { type: 'crontab' as const, value: schedule },
				checkinMargin: monitor.checkinMargin,
				maxRuntime: monitor.maxRuntime,
				timezone
			}
		};
	};

	const runJob = (schedule: CronSchedule): Promise<unknown> => {
		const checkIn = monitorConfig(schedule);
		if (!checkIn) return run();
		return Sentry.withMonitor(checkIn.slug, run, checkIn.config);
	};

	return async ({ request }) => {
		const authResult = verifyCronAuthorization(request.headers.get('authorization'), secret);

		if (!authResult.authorized) {
			logger.warn('⚠️ Unauthorized cron job attempt', { reason: authResult.reason });
			return Response.json({ error: 'Unauthorized' }, { status: 401 });
		}

		try {
			const planned: CronPlan = plan ? await plan(request) : { skip: false };
			if (planned.skip) {
				logger.info(`⏭️ Cron job skipped: ${name}`, { result: planned.result });
				const slot = planned.checkIn && monitorConfig(planned.checkIn);
				if (slot) Sentry.captureCheckIn({ monitorSlug: slot.slug, status: 'ok' }, slot.config);
				return Response.json({
					success: true,
					timestamp: new Date().toISOString(),
					result: planned.result
				});
			}
			logger.info(`⏰ Starting cron job: ${name}`);
			const result = await runJob(planned);
			logger.info(`✅ Cron job completed: ${name}`);
			return Response.json({
				success: true,
				timestamp: new Date().toISOString(),
				...(result === undefined ? {} : { result })
			});
		} catch (error) {
			logger.error(`❌ Cron job failed: ${name}`, { error });
			return Response.json({ error: 'Job failed' }, { status: 500 });
		}
	};
}
