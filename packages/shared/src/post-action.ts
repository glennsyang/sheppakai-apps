import { deserialize, type ActionResult } from '$app/forms';

/**
 * Only for saves that have no form to enhance (drag-and-drop). The `x-sveltekit-action` header
 * makes an expired session come back as a redirect rather than look like a successful save.
 */
export async function postAction(action: string, formData: FormData): Promise<ActionResult> {
	const response = await fetch(`?/${action}`, {
		method: 'POST',
		headers: { 'x-sveltekit-action': 'true' },
		body: formData
	});
	return deserialize(await response.text());
}

export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Sign in again.';

/** `requireAuth` answers with `fail(401)`, `getUser` with a redirect. */
export function isSessionExpired(result: ActionResult): boolean {
	return result.type === 'redirect' || (result.type === 'failure' && result.status === 401);
}
