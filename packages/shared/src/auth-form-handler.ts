import { isRedirect } from '@sveltejs/kit';
import { message } from 'sveltekit-superforms/server';
import type { SuperValidated } from 'sveltekit-superforms/server';

type MessageOptions = NonNullable<Parameters<typeof message>[2]>;

interface AuthFormActionOptions {
	loggerContext: string;
	fallbackMessage: string;
	/**
	 * Pass `'success'` where failure must look the same (forgot-password hides whether an account
	 * exists).
	 */
	errorType?: App.Superforms.Message['type'];
	status?: MessageOptions['status'];
}

interface AuthFormHandlerDeps {
	logger: { error(message: string, error?: unknown): void };
	getErrorMessage: (error: unknown, fallback: string) => string;
}

export function invalidAuthForm<TForm extends Record<string, unknown>>(
	form: SuperValidated<TForm>,
	text = 'Please correct the errors in the form.'
) {
	return message(form, { type: 'error', text }, { status: 400 });
}

export function createAuthFormHandler(deps: AuthFormHandlerDeps) {
	const { logger, getErrorMessage } = deps;

	return async function handleAuthFormAction<TForm extends Record<string, unknown>>(
		form: SuperValidated<TForm>,
		action: () => Promise<unknown>,
		options: AuthFormActionOptions
	): Promise<unknown> {
		try {
			return await action();
		} catch (error) {
			if (isRedirect(error)) {
				throw error;
			}

			logger.error(options.loggerContext, error);
			const errorMessage = getErrorMessage(error, options.fallbackMessage);

			return message(
				form,
				{ type: options.errorType ?? 'error', text: errorMessage },
				{ status: (options.status ?? 400) as MessageOptions['status'] }
			);
		}
	};
}
