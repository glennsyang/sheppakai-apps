import { describe, expect, it } from 'vitest';

import { checkTrackedCap } from './tracked-securities';

const six = new Set(['a', 'b', 'c', 'd', 'e', 'f']);

describe('checkTrackedCap', () => {
	it('blocks a change that would make a 7th tracked security, with a reason', () => {
		const result = checkTrackedCap({ before: six, after: new Set([...six, 'g']), max: 6 });

		expect(result).toEqual({ ok: false, reason: expect.stringMatching(/6 securities/) });
	});

	it('allows a 6th', () => {
		const five = new Set(['a', 'b', 'c', 'd', 'e']);

		expect(checkTrackedCap({ before: five, after: six, max: 6 })).toEqual({ ok: true });
	});

	it('allows more of a security already tracked when at the cap', () => {
		expect(checkTrackedCap({ before: six, after: six, max: 6 })).toEqual({ ok: true });
	});

	it('allows swapping one tracked security for another at the cap', () => {
		const swapped = new Set(['a', 'b', 'c', 'd', 'e', 'g']);

		expect(checkTrackedCap({ before: six, after: swapped, max: 6 })).toEqual({ ok: true });
	});

	it('never blocks a change that adds nothing, even when already over the cap', () => {
		const seven = new Set([...six, 'g']);

		expect(checkTrackedCap({ before: seven, after: six, max: 3 })).toEqual({ ok: true });
	});
});
