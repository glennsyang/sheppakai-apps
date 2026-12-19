import { isRedirect } from '@sveltejs/kit';
import { message, type SuperValidated } from 'sveltekit-superforms';

import { formatMoney } from '#lib/decimal.js';
import { formatLocalTimestamp } from '#lib/utils/dates.js';

import type { AlertWriteResult } from '../alerts';
import { logger } from '../logger';
import { pageText } from '../write-result';

/**
 * Runs a write that can arm an Alert (`writeAlert`, `writeWatch`) for a form. A refusal answers
 * its status and reason; one the newest close already meets saves with a `warning`, since it
 * fires at the next Daily update; a throw is logged and answers `failure` with a 500.
 */
export async function handleAlertingWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	write: () => AlertWriteResult,
	{
		success,
		failure,
		logContext,
		logFields
	}: { success: string; failure: string; logContext: string; logFields: Record<string, unknown> }
) {
	try {
		const result = write();
		if (!result.ok) {
			return message(form, { type: 'error', text: pageText(result) }, { status: result.status });
		}
		if (result.met) {
			return message(form, {
				type: 'warning',
				text:
					`${success} The alert is already met: the close on ` +
					`${formatLocalTimestamp(result.met.date)} was $${formatMoney(result.met.close)}, ` +
					'so it fires at the next daily update.'
			});
		}
		return message(form, { type: 'success', text: success });
	} catch (error) {
		if (isRedirect(error)) throw error;
		logger.error(logContext, error, logFields);
		return message(form, { type: 'error', text: failure }, { status: 500 });
	}
}
