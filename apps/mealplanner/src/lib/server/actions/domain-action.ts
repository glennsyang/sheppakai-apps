import { isRedirect } from '@sveltejs/kit';
import { message } from 'sveltekit-superforms';
import type { SuperValidated } from 'sveltekit-superforms';

import { logger } from '#lib/server/logger.js';

interface DomainActionOptions {
	loggerContext: string;
	fallbackMessage: string;
	successMessage: string;
	logFields?: Record<string, unknown>;
	/** Return `undefined` to fall back to `fallbackMessage` with a 500. */
	expectedError?: (err: unknown) => { text: string; status: 404 | 409 } | undefined;
}

export async function handleDomainAction<TForm extends Record<string, unknown>>(
	form: SuperValidated<TForm>,
	action: () => Promise<unknown>,
	options: DomainActionOptions
) {
	try {
		await action();
		return message(form, { type: 'success', text: options.successMessage });
	} catch (err) {
		if (isRedirect(err)) throw err;
		const expected = options.expectedError?.(err);
		if (expected) {
			logger.warn(options.loggerContext, { ...options.logFields, error: String(err) });
			return message(form, { type: 'error', text: expected.text }, { status: expected.status });
		}
		logger.error(options.loggerContext, err, options.logFields);
		return message(form, { type: 'error', text: options.fallbackMessage }, { status: 500 });
	}
}
