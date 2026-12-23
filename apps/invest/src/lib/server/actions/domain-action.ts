import { isRedirect } from '@sveltejs/kit';
import { message } from 'sveltekit-superforms';
import type { SuperValidated } from 'sveltekit-superforms';

import { logger } from '#lib/server/logger.js';

interface DomainActionOptions {
	loggerContext: string;
	fallbackMessage: string;
	successMessage: string;
	logFields?: Record<string, unknown>;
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
		logger.error(options.loggerContext, err, options.logFields);
		return message(form, { type: 'error', text: options.fallbackMessage }, { status: 500 });
	}
}
