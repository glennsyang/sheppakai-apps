import { message, type SuperValidated } from 'sveltekit-superforms';

import { maxTrackedSecurities } from '../app-settings';
import { type SplitChange, writeSplit } from '../splits';
import { type TransactionChange, writeTransaction } from '../transactions';
import { pageText, type WriteResult } from '../write-result';
import { handleDomainAction } from './domain-action';

export async function handleGuardedWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	write: () => WriteResult | Promise<WriteResult>,
	options: Parameters<typeof handleDomainAction>[2]
) {
	// `as`: TypeScript can't see the assignment inside the callback.
	let outcome = { ok: true } as WriteResult;
	const result = await handleDomainAction(
		form,
		async () => {
			outcome = await write();
		},
		options
	);
	if (outcome.ok) return result;
	return message(form, { type: 'error', text: pageText(outcome) }, { status: outcome.status });
}

export function handleSplitWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	userId: string,
	change: SplitChange,
	options: Parameters<typeof handleDomainAction>[2]
) {
	return handleGuardedWrite(form, () => writeSplit(userId, change), options);
}

export function handleTransactionWrite<T extends Record<string, unknown>>(
	form: SuperValidated<T>,
	userId: string,
	change: TransactionChange,
	options: Parameters<typeof handleDomainAction>[2]
) {
	return handleGuardedWrite(
		form,
		() => writeTransaction(userId, change, { maxTracked: maxTrackedSecurities() }),
		options
	);
}
