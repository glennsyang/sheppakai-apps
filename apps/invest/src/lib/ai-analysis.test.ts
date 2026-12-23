import { describe, expect, it } from 'vitest';

import { type LatestStance, newerStance } from './ai-analysis';

const morning: LatestStance = {
	stance: 'buy_now',
	day: '2026-12-04',
	createdAt: new Date('2026-12-04T17:00:00Z')
};
const noon: LatestStance = {
	stance: 'wait_for_target',
	day: '2026-12-04',
	createdAt: new Date('2026-12-04T20:00:00Z')
};

describe('newerStance', () => {
	it('keeps the one shown when Analyze answers an older saved one', () => {
		expect(newerStance(noon, morning)).toBe(noon);
	});

	it('takes a newer answer, one made in the same second, or the first one', () => {
		const sameSecond: LatestStance = { ...noon, stance: 'pass' };

		expect(newerStance(morning, noon)).toBe(noon);
		expect(newerStance(noon, sameSecond)).toBe(sameSecond);
		expect(newerStance(undefined, morning)).toBe(morning);
	});
});
