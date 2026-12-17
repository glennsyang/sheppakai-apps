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

/** Sentry Cron Monitoring config; see `docs/SENTRY.md` ("Cron monitors"). */
export type CronMonitor = {
	/** Sentry monitor slug, e.g. `<app>-<job>`. */
	slug: string;
	/**
	 * Crontab in UTC (or in a `plan`'s time zone). Must match the `cron:` line in the app's `.github/workflows/*-cron.yml`,
	 * unless a `plan` gives each call its own schedule.
	 */
	schedule: string;
	/** Minutes a check-in may be late before Sentry reports a miss. */
	checkinMargin?: number;
	/** Minutes a run may stay in progress before Sentry marks it failed. */
	maxRuntime?: number;
};

/** A monitor schedule for one call: a crontab in `timezone` (default `Etc/UTC`). */
type CronSchedule = { schedule?: string; timezone?: string };

/**
 * What one authorized call does, decided before the job runs: `skip` answers 200 with `result`
 * and sends no check-in, unless `checkIn` asks for one `ok` check-in on that schedule (a slot
 * whose work already ran). Otherwise the job runs, checking in with this call's `schedule` and
 * `timezone` when given (Sentry upserts the monitor, so a changed schedule carries through).
 */
export type CronPlan =
	| { skip: true; result: unknown; checkIn?: CronSchedule }
	| ({ skip: false } & CronSchedule);

/**
 * Builds a cron `POST` handler: rejects anything not carrying `Bearer <secret>`, then runs
 * the job and answers `{ success, timestamp, result? }`, or a logged 500 if it throws.
 * With `monitor` set, authorized production runs report check-ins to Sentry Cron Monitoring;
 * a 401 sends none, so an unauthorized call surfaces as a missed run. With `plan` set, each
 * authorized call first asks it whether to run (see `CronPlan`); a plan that throws is a 500.
 */
export function createCronHandler(options: {
	/** The app's `CRON_SECRET`; a missing, blank or short secret fails closed. */
	secret: string | undefined;
	/** Human-readable job name for the start/finish/failure log lines. */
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

	/** The monitor config for a call; undefined when no check-in may be sent. */
	const monitorConfig = ({ schedule = monitor?.schedule, timezone = 'Etc/UTC' }: CronSchedule) => {
		// Same dev rule as @sheppakai/logger's IS_DEV: local runs must not pollute the monitors.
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
