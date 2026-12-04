import { message, type SuperValidated } from 'sveltekit-superforms';

import { handleDomainAction } from './domain-action';

/** A guarded write's answer: done, or refused with a status and a reason for the user. */
export type WriteResult = { ok: true } | { ok: false; status: 404 | 409; text: string };

/**
 * `handleDomainAction` around a guarded write (`writeTransaction`, `writeSplit`): a refusal
 * (below zero, the tracked cap, or a row that no longer exists) answers its own status and reason
 * in place of the success message.
 */
export async function handleGuardedWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	write: () => WriteResult,
	options: Parameters<typeof handleDomainAction>[2]
) {
	// `as`: assigned inside the callback, which TypeScript cannot see when narrowing.
	let outcome = { ok: true } as WriteResult;
	const result = await handleDomainAction(
		form,
		async () => {
			outcome = write();
		},
		options
	);
	if (outcome.ok) return result;
	return message(form, { type: 'error', text: outcome.text }, { status: outcome.status });
}
