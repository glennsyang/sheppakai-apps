import { readFileSync } from 'node:fs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		debug: vi.fn<() => void>(),
		info: vi.fn<() => void>(),
		warn: vi.fn<() => void>(),
		error: vi.fn<() => void>()
	}
}));

import type { ImportPlan } from '#lib/server/brokerage-import/index.js';
import { investmentAccount, security } from '#lib/server/db/schema/index.js';
import { createTestDb, TEST_USER } from '#lib/server/db/test-db.js';
import { actionEvent, runAction } from '#lib/test-utils/action-event.js';

import { actions } from './+page.server';

type TestDb = ReturnType<typeof createTestDb>;

const DRIP = readFileSync(
	new URL(
		'../../../../lib/server/brokerage-import/fixtures/wealthsimple-drip.csv',
		import.meta.url
	),
	'utf8'
);

function upload(file: File | null) {
	return runAction(
		actions.preview,
		actionEvent('/transactions/import', 'preview', { file }, { user: TEST_USER })
	) as Promise<Awaited<ReturnType<typeof runAction>> & { preview?: ImportPlan; csv?: string }>;
}

beforeEach(() => {
	const db = createTestDb();
	state.db = db;
	(db as TestDb)
		.insert(investmentAccount)
		.values({
			id: 'acc-tfsa',
			userId: TEST_USER.id,
			name: 'TFSA',
			type: 'tfsa',
			baseCurrency: 'CAD'
		})
		.run();
	(db as TestDb)
		.insert(security)
		.values({ ticker: 'XEQT', market: 'TSX', name: 'XEQT', type: 'etf', currency: 'CAD' })
		.run();
});

describe('preview', () => {
	it('previews an uploaded export and hands its text back for the confirm step', async () => {
		const result = await upload(new File([DRIP], 'activities-export.csv', { type: 'text/csv' }));

		expect(result.csv).toBe(DRIP);
		expect(result.preview?.rows).toHaveLength(24);
		expect(result.preview?.accounts).toEqual([
			{ externalAccountId: 'WS0000001CAD', name: 'TFSA', accountId: null, linked: false }
		]);
		// Only XEQT is a Security here: MFC and POW rows need one picked, not dropped.
		expect(result.preview?.rows.filter((r) => r.status === 'needsSecurity')).toHaveLength(16);
	});

	it('refuses a file that is not an activity export', async () => {
		const result = await upload(new File(['a,b\n1,2'], 'other.csv', { type: 'text/csv' }));

		expect(result.status).toBe(400);
		expect(result.data?.form.message?.text).toMatch(/Wealthsimple activity export/);
	});

	it('asks for a file when none is chosen', async () => {
		const result = await upload(null);

		expect(result.status).toBe(400);
		expect(result.data?.form.valid).toBe(false);
	});
});
