import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as schema from '#lib/server/db/schema/index.js';
import type { Db } from '#lib/server/notification-jobs/run-job.js';
import { buildTestDb, TEST_USER } from '#lib/server/notification-jobs/test-harness.js';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('#lib/server/db/index.js', () => ({ getDb: () => state.db }));

const { getAllTags, loadTaskBoardData } = await import('./board');

// Tuesday 1:00 PM in Vancouver.
const NOW = new Date('2026-11-24T20:00:00Z');
const OTHER_USER = { id: 'user-2', name: 'Other', email: 'other@example.com' };

type Filters = Parameters<typeof loadTaskBoardData>[1];
type NewTask = Partial<typeof schema.tasks.$inferInsert>;

function addTasks(...rows: (NewTask & { title: string })[]) {
	const db = state.db as Db;
	const offset = db.select().from(schema.tasks).all().length;
	db.insert(schema.tasks)
		.values(
			rows.map((row, i) => ({
				userId: TEST_USER.id,
				taskNumber: offset + i + 1,
				priority: 2,
				...row
			}))
		)
		.run();
}

async function titles(filters: Partial<Filters> = {}) {
	const rows = await loadTaskBoardData(TEST_USER.id, {
		priority: [],
		tag: [],
		dueDate: [],
		...filters
	});
	return rows.map((row) => row.title);
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	const db = buildTestDb();
	state.db = db;
	db.insert(schema.user)
		.values({ ...OTHER_USER, createdAt: NOW, updatedAt: NOW })
		.run();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('loadTaskBoardData', () => {
	it("never returns another user's tasks, even when several filters match them", async () => {
		const shared = { description: 'garden', tags: '["home"]', dueDate: '2026-11-24' };
		addTasks(
			{ title: 'Mine', ...shared },
			{ title: 'Theirs', ...shared, userId: OTHER_USER.id, priority: 1 }
		);

		expect(await titles()).toEqual(['Mine']);
		expect(
			await titles({
				keyword: 'garden',
				priority: [1, 2],
				tag: ['home', 'work'],
				state: 'new',
				dueDate: ['today']
			})
		).toEqual(['Mine']);
	});

	it('filters by state and by any of several priorities', async () => {
		addTasks(
			{ title: 'One', priority: 1 },
			{ title: 'Two', priority: 2 },
			{ title: 'Three', priority: 3, state: 'blocked' }
		);

		expect(await titles({ state: 'blocked' })).toEqual(['Three']);
		expect(await titles({ priority: [1, 3], state: 'new' })).toEqual(['One']);
		expect((await titles({ priority: [1, 3] })).toSorted()).toEqual(['One', 'Three']);
	});

	it('finds a keyword in the title or the description', async () => {
		addTasks(
			{ title: 'Water plants' },
			{ title: 'Errand', description: 'buy a water filter' },
			{ title: 'Other' }
		);

		expect(await titles({ keyword: 'water' })).toEqual(['Water plants', 'Errand']);
	});

	it('matches whole tags only', async () => {
		addTasks(
			{ title: 'Home', tags: '["home"]' },
			{ title: 'Homework', tags: '["homework"]' },
			{ title: 'Both', tags: '["work","home"]' }
		);

		expect(await titles({ tag: ['home'] })).toEqual(['Home', 'Both']);
		expect(await titles({ tag: ['work', 'homework'] })).toEqual(['Homework', 'Both']);
	});

	it('filters by urgency against the date in Vancouver', async () => {
		// Already the 25th in UTC, still the 24th in Vancouver.
		vi.setSystemTime(new Date('2026-11-25T05:00:00Z'));
		addTasks(
			{ title: 'Late', dueDate: '2026-11-23' },
			{ title: 'Today', dueDate: '2026-11-24' },
			{ title: 'Later', dueDate: '2026-11-25' },
			{ title: 'Undated' }
		);

		expect(await titles({ dueDate: ['overdue'] })).toEqual(['Late']);
		expect(await titles({ dueDate: ['today'] })).toEqual(['Today']);
		expect(await titles({ dueDate: ['overdue', 'upcoming'] })).toEqual(['Late', 'Later']);
		expect(await titles()).toHaveLength(4);
	});

	it('orders a column by its saved order, before priority', async () => {
		addTasks(
			{ title: 'Second', sortOrder: 1, priority: 1 },
			{ title: 'First', sortOrder: 0, priority: 4 }
		);

		expect(await titles()).toEqual(['First', 'Second']);
	});

	it('returns tags as a list', async () => {
		addTasks({ title: 'Tagged', tags: '["home","work"]' });
		const [row] = await loadTaskBoardData(TEST_USER.id, { priority: [], tag: [], dueDate: [] });
		expect(row.tags).toEqual(['home', 'work']);
	});
});

describe('getAllTags', () => {
	it("lists the user's own tags once each, alphabetically", async () => {
		addTasks(
			{ title: 'A', tags: '["work","home"]' },
			{ title: 'B', tags: '["home"]' },
			{ title: 'C' },
			{ title: 'D', tags: '["secret"]', userId: OTHER_USER.id }
		);

		expect(await getAllTags(TEST_USER.id)).toEqual(['home', 'work']);
	});
});
