import { getDb } from '../db/index';
import {
	brokerageAccountLinkQueries,
	investmentAccountQueries,
	securityQueries,
	splitQueries,
	transactionQueries
} from '../db/queries';
import type { SyncDb } from '../db/queries/transactions';
import { trackedApartFromHoldings } from '../tracked-securities';
import { checkHoldings } from '../transactions';
import { type Refusal, refuse } from '../write-result';
import {
	type ImportPlan,
	importedTransactions,
	type ImportSnapshot,
	keptRows,
	planImport,
	type RowDecision,
	type SecurityChoice
} from './plan';

// Brokerage import (glossary): `previewImport` plans an uploaded Wealthsimple export against
// what's recorded; `confirmImport` plans it again and applies it in one database transaction, so
// every guard (duplicates, below zero, a Dividend with no prior Buy, the Tracked securities cap)
// is checked against the records as they are when it's saved. The export's text is never stored.
// Securities picked in the preview come through the shared picker (`pickSecurity`), which adds
// and Backfills a new one as soon as it's picked.

export type { ImportPlan } from './plan';

/** A link the user picked in the preview for a Wealthsimple account not linked yet. */
type ChosenLink = { externalAccountId: string; accountId: string };

/** What the user chose in the preview: account links, Securities for symbols, keep or skip. */
export type ImportChoices = {
	links: ChosenLink[];
	securities: SecurityChoice[];
	decisions: RowDecision[];
};

type ImportOptions = { maxTracked: number };

/** What was done: rows added, rows already recorded, rows skipped. */
type ImportCounts = { added: number; recorded: number; skipped: number };

/** The user's records as the plan needs them, with the user's choices from the preview. */
function loadSnapshot(
	db: SyncDb,
	userId: string,
	choices: ImportChoices,
	{ maxTracked }: ImportOptions
): ImportSnapshot {
	return {
		links: brokerageAccountLinkQueries.listForUser(db, userId, 'wealthsimple'),
		chosen: choices.links,
		securityChoices: choices.securities,
		decisions: choices.decisions,
		accounts: investmentAccountQueries.listByUserId(userId),
		securities: securityQueries.all(db),
		// Every user's: an Account belongs to one user, so another's never matches, and the cap
		// counts Securities held anywhere.
		transactions: transactionQueries.allForDerivation(db),
		cashTransactions: transactionQueries.depositsAndWithdrawalsByUserId(db, userId),
		splits: splitQueries.applied(db),
		trackedApartFromHoldings: [...trackedApartFromHoldings(db)],
		maxTracked
	};
}

/** The preview of `text`, or why it can't be read. */
export function previewImport(
	userId: string,
	text: string,
	choices: ImportChoices,
	options: ImportOptions
): ImportPlan | { error: string } {
	return planImport(text, loadSnapshot(getDb(), userId, choices, options));
}

/**
 * Saves the plan's kept rows and its links, inside the caller's database transaction, unless a
 * row's account is still unlinked, a kept row is flagged as breaking a rule, or the rows together
 * break a Holdings guard or the Tracked securities cap; then nothing is saved.
 */
function applyImport(
	db: SyncDb,
	userId: string,
	plan: ImportPlan,
	{ maxTracked }: ImportOptions
): Refusal | ({ ok: true } & ImportCounts) {
	const unlinked = plan.accounts.find((a) => a.accountId === null);
	if (unlinked) {
		return refuse(409, `Choose the account to import Wealthsimple's ${unlinked.name} into.`);
	}

	// Every kept row, Deposits and Withdrawals included, in import order.
	const kept = keptRows(plan.rows);
	const flagged = kept.find(({ row }) => row.flag !== null);
	if (flagged) return refuse(409, `Skip the row of ${flagged.row.date} first: ${flagged.row.flag}`);

	const added = importedTransactions(plan.rows).map(({ transaction }) => transaction);
	const refused = checkHoldings(db, userId, [], added, maxTracked);
	if (refused && !refused.ok) return refused;

	// Only new links: a stored one is never changed here.
	for (const account of plan.accounts) {
		if (account.accountId === null || account.linked) continue;
		brokerageAccountLinkQueries.insert(db, userId, 'wealthsimple', {
			externalAccountId: account.externalAccountId,
			accountId: account.accountId
		});
	}
	for (const { row, accountId } of kept) {
		const { externalAccountId: _external, accountId: _account, ...rest } = row.values;
		transactionQueries.insert(db, userId, { ...rest, accountId });
	}

	const recorded = plan.rows.filter((r) => r.status === 'recorded').length;
	return {
		ok: true,
		added: kept.length,
		recorded,
		skipped: plan.rows.length - kept.length - recorded
	};
}

/** Plans `text` again and applies it, all in one database transaction. */
export function confirmImport(
	userId: string,
	text: string,
	choices: ImportChoices,
	options: ImportOptions
): Refusal | ({ ok: true } & ImportCounts) {
	return getDb().transaction((db) => {
		const plan = planImport(text, loadSnapshot(db, userId, choices, options));
		if ('error' in plan) return refuse(409, plan.error);
		return applyImport(db, userId, plan, options);
	});
}
