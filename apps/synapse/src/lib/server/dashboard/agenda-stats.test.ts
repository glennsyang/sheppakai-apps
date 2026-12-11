import { describe, expect, it } from 'vitest';

import { addDaysToDateString } from '#lib/utils/date.js';

import { buildKeepUpItems } from './agenda-stats';

const TODAY = '2026-11-24';

type Entry = { date: string; completed: boolean; title: string; templateGroupId: string | null };

/** One entry per day for the `days` days ending yesterday; the first `done` are ticked off. */
function standingItem(
	group: string,
	{ days, done, title = group }: { days: number; done: number; title?: string }
): Entry[] {
	return Array.from({ length: days }, (_, i) => ({
		date: addDaysToDateString(TODAY, -(i + 1)),
		completed: i < done,
		title,
		templateGroupId: group
	}));
}

function build(entries: Entry[], active: string[] = [...new Set(entries.map(groupOf))]) {
	return buildKeepUpItems(entries, new Set(active), TODAY);
}

function groupOf(entry: Entry): string {
	return entry.templateGroupId ?? '';
}

describe('buildKeepUpItems', () => {
	it('counts the scheduled days ticked off in the 28 days ending yesterday', () => {
		const entries = [
			...standingItem('stretch', { days: 20, done: 15 }),
			// 29 days ago: outside the window.
			{
				date: addDaysToDateString(TODAY, -29),
				completed: false,
				title: 'stretch',
				templateGroupId: 'stretch'
			}
		];

		expect(build(entries)).toEqual([
			{ key: 'stretch', title: 'stretch', done: 15, scheduled: 20, verdict: 'on-track' }
		]);
	});

	it('counts today only once it is ticked off', () => {
		const base = standingItem('stretch', { days: 10, done: 10 });
		const today = (completed: boolean): Entry => ({
			date: TODAY,
			completed,
			title: 'stretch',
			templateGroupId: 'stretch'
		});

		expect(build([...base, today(false)])[0]).toMatchObject({ done: 10, scheduled: 10 });
		expect(build([...base, today(true)])[0]).toMatchObject({ done: 11, scheduled: 11 });
	});

	it('gives a verdict at 70% and 40%, and none under 4 scheduled days', () => {
		const verdictFor = (days: number, done: number) =>
			build(standingItem('item', { days, done }))[0]?.verdict;

		expect(verdictFor(10, 7)).toBe('on-track');
		expect(verdictFor(10, 6)).toBe('slipping');
		expect(verdictFor(10, 4)).toBe('slipping');
		expect(verdictFor(10, 3)).toBe('off-track');
		expect(verdictFor(4, 0)).toBe('off-track');
		expect(verdictFor(3, 3)).toBe('too-new');
	});

	it('leaves out one-off agenda items and ended standing items', () => {
		const oneOff = standingItem('x', { days: 10, done: 0 }).map((e) => ({
			...e,
			templateGroupId: null
		}));
		const ended = standingItem('ended', { days: 10, done: 0 });
		const kept = standingItem('kept', { days: 10, done: 10 });

		expect(build([...oneOff, ...ended, ...kept], ['kept']).map((i) => i.key)).toEqual(['kept']);
	});

	it('puts the worst verdict first, then the lowest rate', () => {
		const items = build([
			...standingItem('new', { days: 2, done: 0 }),
			...standingItem('on-track-90', { days: 10, done: 9 }),
			...standingItem('on-track-70', { days: 10, done: 7 }),
			...standingItem('slipping', { days: 10, done: 5 }),
			...standingItem('off-track', { days: 10, done: 1 })
		]);

		expect(items.map((i) => i.key)).toEqual([
			'off-track',
			'slipping',
			'on-track-70',
			'on-track-90',
			'new'
		]);
	});

	it('uses the title from the most recent day', () => {
		const entries = standingItem('read', { days: 10, done: 5, title: 'Read' });
		entries[0] = { ...entries[0], title: 'Read daily text' };

		expect(build(entries)[0]?.title).toBe('Read daily text');
	});
});
