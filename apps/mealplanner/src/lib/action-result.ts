import type { ActionResult } from '$app/forms';
import { isRecord } from '@sheppakai/shared/guards';

/**
 * Every planner/pantry failure carries `{ form }` with a superforms `message`, except a thrown
 * error or a 401 `{ error }`.
 */
export function actionFailureText(result: ActionResult, fallback: string): string {
	if (result.type === 'failure') {
		const form: unknown = result.data?.form;
		const message = isRecord(form) ? form.message : undefined;
		if (isRecord(message) && typeof message.text === 'string' && message.text) return message.text;
	}
	return fallback;
}
