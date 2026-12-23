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

// `confirmImport` plans again and applies in one database transaction, so every guard runs against
// the records as they are at save time. The export's text is never stored.

export type { ImportPlan } from './plan';

type ChosenLink = { externalAccountId: string; accountId: string };

export type ImportChoices = {
	links: ChosenLink[];
	securities: SecurityChoice[];
	decisions: RowDecision[];
};

type ImportOptions = { maxTracked: number };

type ImportCounts = { added: number; recorded: number; skipped: number };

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
		// Every user's: the Tracked securities cap counts Securities held anywhere.
		transactions: transactionQueries.allForDerivation(db),
		cashTransactions: transactionQueries.depositsAndWithdrawalsByUserId(db, userId),
		splits: splitQueries.applied(db),
		trackedApartFromHoldings: [...trackedApartFromHoldings(db)],
		maxTracked
	};
}

export function previewImport(
	userId: string,
	text: string,
	choices: ImportChoices,
	options: ImportOptions
): ImportPlan | { error: string } {
	return planImport(text, loadSnapshot(getDb(), userId, choices, options));
}

/**
 * Runs inside the caller's transaction. Saves nothing if any kept row is unlinked, flagged or
 * breaks a guard.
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
