import { getDb } from '../db/index';
import {
	brokerageAccountLinkQueries,
	investmentAccountQueries,
	securityQueries,
	transactionQueries
} from '../db/queries';
import type { SyncDb } from '../db/queries/transactions';
import type { HoldingTransaction } from '../holdings/derive';
import { checkHoldings } from '../transactions';
import { type Refusal, refuse } from '../write-result';
import { type ImportPlan, type ImportSnapshot, planImport, type PlanRow } from './plan';

// Brokerage import (glossary): `previewImport` plans an uploaded Wealthsimple export against
// what's recorded; `confirmImport` plans it again and applies it in one database transaction, so
// every guard (duplicates, below zero, a Dividend with no prior Buy, the Tracked securities cap)
// is checked against the records as they are when it's saved. The export's text is never stored.

export type { ImportPlan } from './plan';

/** A link the user picked in the preview for a Wealthsimple account not linked yet. */
export type ChosenLink = { externalAccountId: string; accountId: string };

/** What was done: rows added, rows already recorded, rows skipped. */
type ImportCounts = { added: number; recorded: number; skipped: number };

/** The user's records as the plan needs them; `chosen` links fill in unlinked accounts. */
function loadSnapshot(db: SyncDb, userId: string, chosen: ChosenLink[]): ImportSnapshot {
	const stored = brokerageAccountLinkQueries.listForUser(db, userId, 'wealthsimple');
	const extra = chosen.filter(
		(c) => !stored.some((s) => s.externalAccountId === c.externalAccountId)
	);
	return {
		links: [...stored, ...extra],
		accounts: investmentAccountQueries.listByUserId(userId),
		securities: securityQueries.all(db),
		// Every user's: an Account belongs to one user, so another's never matches.
		transactions: transactionQueries.allForDerivation(db)
	};
}

/** The preview of `text`, or why it can't be read. */
export function previewImport(
	userId: string,
	text: string,
	chosen: ChosenLink[]
): ImportPlan | { error: string } {
	return planImport(text, loadSnapshot(getDb(), userId, chosen));
}

/**
 * Saves the plan's new rows and its links, inside the caller's database transaction, unless a
 * row's account is still unlinked or the rows together break a Holdings guard or the Tracked
 * securities cap; then nothing is saved.
 */
function applyImport(
	db: SyncDb,
	userId: string,
	plan: ImportPlan,
	{ maxTracked }: { maxTracked: number }
): Refusal | ({ ok: true } & ImportCounts) {
	const unlinked = plan.accounts.find((a) => a.accountId === null);
	if (unlinked) {
		return refuse(409, `Choose the account to import Wealthsimple's ${unlinked.name} into.`);
	}

	// In date order, then file order: each is entered after the last (same-date tie-break).
	const rows = plan.rows
		.flatMap((r) => (r.status === 'new' ? [{ line: r.line, values: r.values }] : []))
		.toSorted((a, b) => a.values.date.localeCompare(b.values.date) || a.line - b.line);
	const added = rows.map(({ values }, i): HoldingTransaction => {
		const { accountId } = values;
		if (accountId === null) throw new Error('A linked account lost its link');
		return {
			id: `\u0000import${i}`,
			accountId,
			securityId: values.securityId,
			type: values.type,
			date: values.date,
			entryOrder: Number.MAX_SAFE_INTEGER - rows.length + i,
			quantity: values.quantity,
			price: values.price,
			commission: values.commission,
			amount: values.amount,
			fxRate: values.fxRate
		};
	});

	const refused = checkHoldings(db, userId, [], added, maxTracked);
	if (refused && !refused.ok) return refused;

	for (const account of plan.accounts) {
		if (account.accountId === null) continue;
		brokerageAccountLinkQueries.insert(db, userId, 'wealthsimple', {
			externalAccountId: account.externalAccountId,
			accountId: account.accountId
		});
	}
	for (const { values } of rows) {
		const { externalAccountId: _external, accountId, ...rest } = values;
		if (accountId === null) continue;
		transactionQueries.insert(db, userId, { ...rest, accountId });
	}

	const count = (status: PlanRow['status']) => plan.rows.filter((r) => r.status === status).length;
	return { ok: true, added: rows.length, recorded: count('recorded'), skipped: count('skipped') };
}

/** Plans `text` again and applies it, all in one database transaction. */
export function confirmImport(
	userId: string,
	text: string,
	chosen: ChosenLink[],
	options: { maxTracked: number }
): Refusal | ({ ok: true } & ImportCounts) {
	return getDb().transaction((db) => {
		const plan = planImport(text, loadSnapshot(db, userId, chosen));
		if ('error' in plan) return refuse(409, plan.error);
		return applyImport(db, userId, plan, options);
	});
}
