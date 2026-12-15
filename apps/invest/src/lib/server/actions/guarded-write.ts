import { MAX_TRACKED_SECURITIES } from '$app/env/private';
import { message, type SuperValidated } from 'sveltekit-superforms';

import { type SplitChange, writeSplit } from '../splits';
import { type TransactionChange, writeTransaction } from '../transactions';
import type { WriteResult } from '../write-result';
import { handleDomainAction } from './domain-action';

/**
 * `handleDomainAction` around a guarded write (`writeTransaction`, `writeSplit`): a refusal
 * (below zero, the tracked cap, or a row that no longer exists) answers its own status and reason
 * in place of the success message.
 */
async function handleGuardedWrite<T extends Record<string, unknown>>(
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

/** `handleGuardedWrite` around `writeSplit` for the user. */
export function handleSplitWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	userId: string,
	change: SplitChange,
	options: Parameters<typeof handleDomainAction>[2]
) {
	return handleGuardedWrite(form, () => writeSplit(userId, change), options);
}

/** `handleGuardedWrite` around `writeTransaction` for the user. */
export function handleTransactionWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	userId: string,
	change: TransactionChange,
	options: Parameters<typeof handleDomainAction>[2]
) {
	return handleGuardedWrite(
		form,
		() => writeTransaction(userId, change, { maxTracked: MAX_TRACKED_SECURITIES }),
		options
	);
}
