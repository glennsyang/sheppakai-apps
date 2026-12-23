import type { ActionResult } from '$app/forms';

import { isRecord } from './guards';

function isMessage(value: unknown): value is App.Superforms.Message {
	return (
		isRecord(value) &&
		(value.type === 'error' || value.type === 'success' || value.type === 'warning') &&
		typeof value.text === 'string'
	);
}

/**
 * `data.error` is the `requireAuth` / `requireAdmin` 401/403, which runs before there is a form to
 * carry a message.
 */
export function actionMessage(
	result: ActionResult,
	fallbacks: { success: string; error: string }
): App.Superforms.Message {
	if (result.type === 'redirect') {
		return { type: 'success', text: fallbacks.success };
	}

	if (result.type === 'error') {
		// handleError's message is generic, so the action's fallback reads better.
		return { type: 'error', text: fallbacks.error };
	}

	const data = result.data as { form?: { message?: unknown }; error?: unknown } | undefined;

	if (isMessage(data?.form?.message)) {
		return data.form.message;
	}

	if (result.type === 'failure') {
		return {
			type: 'error',
			text: typeof data?.error === 'string' ? data.error : fallbacks.error
		};
	}

	return { type: 'success', text: fallbacks.success };
}
