import { investmentAccountQueries, securityQueries, transactionQueries } from '../db/queries';
import { deriveStoredHoldings } from './derive';

/** A Holding with something held, as a page shows it. Amounts are full-precision decimal strings. */
type HoldingRow = {
	accountName: string;
	ticker: string;
	market: string;
	currency: string;
	quantity: string;
	averageCostNative: string;
	averageCostCad: string;
	costNative: string;
	costCad: string;
};

/** A sell's realized gain as a page shows it, by Transaction id. */
type RealizedRow = { native: string; cad: string };

const deriveForUser = (userId: string) =>
	deriveStoredHoldings(transactionQueries.forDerivationByUserId(userId));

/** The user's Holdings with anything held, by account name then ticker. */
export async function holdingsForUser(userId: string): Promise<HoldingRow[]> {
	const { holdings } = deriveForUser(userId);
	const accounts = new Map(
		(await investmentAccountQueries.listByUserId(userId)).map((a) => [a.id, a.name])
	);
	const securities = new Map((await securityQueries.list()).map((s) => [s.id, s]));

	return holdings
		.filter((h) => h.quantity.gt(0))
		.map((h) => {
			const held = securities.get(h.securityId);
			return {
				accountName: accounts.get(h.accountId) ?? '',
				ticker: held?.ticker ?? '',
				market: held?.market ?? '',
				currency: held?.currency ?? '',
				quantity: h.quantity.toString(),
				averageCostNative: h.averageCostNative?.toString() ?? '0',
				averageCostCad: h.averageCostCad?.toString() ?? '0',
				costNative: h.costNative.toString(),
				costCad: h.costCad.toString()
			};
		})
		.toSorted(
			(a, b) =>
				a.accountName.localeCompare(b.accountName, undefined, { sensitivity: 'base' }) ||
				a.ticker.localeCompare(b.ticker)
		);
}

/** The realized gain of each of the user's sells. */
export function realizedGainsForUser(userId: string): Map<string, RealizedRow> {
	const { realized } = deriveForUser(userId);
	return new Map(
		[...realized].map(([id, gain]) => [
			id,
			{ native: gain.native.toString(), cad: gain.cad.toString() }
		])
	);
}
