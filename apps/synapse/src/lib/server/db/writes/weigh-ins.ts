// `/api/v1/weigh-ins` adapter: always inserts a new Weigh-in (several per day are allowed).
import type { ApiCreateWeighInInput } from '#lib/server/api/schemas/weigh-ins.js';
import { getDb } from '#lib/server/db/index.js';
import { weightEntries } from '#lib/server/db/schema/index.js';

const weighInColumns = {
	id: weightEntries.id,
	date: weightEntries.date,
	time: weightEntries.time,
	weightLbs: weightEntries.weightLbs,
	createdAt: weightEntries.createdAt,
	updatedAt: weightEntries.updatedAt
};

export async function createWeighInFromApi(userId: string, input: ApiCreateWeighInInput) {
	const [row] = await getDb()
		.insert(weightEntries)
		.values({ userId, date: input.date, time: input.time ?? null, weightLbs: input.weightLbs })
		.returning(weighInColumns);
	return row;
}
