import { describe, expect, it } from 'vitest';

import { pseudonymize } from './log-pseudonym';

const SECRET = 'test_secret_at_least_32_characters_long';

describe('pseudonymize', () => {
	it('is stable for the same input and secret', () => {
		expect(pseudonymize('user@example.com', SECRET)).toBe(pseudonymize('user@example.com', SECRET));
	});

	it('ignores case and surrounding whitespace', () => {
		expect(pseudonymize('  User@Example.COM ', SECRET)).toBe(
			pseudonymize('user@example.com', SECRET)
		);
	});

	it('differs per secret', () => {
		expect(pseudonymize('user@example.com', SECRET)).not.toBe(
			pseudonymize('user@example.com', `${SECRET}-other`)
		);
	});

	it('returns a short hex digest that does not contain the input', () => {
		const hash = pseudonymize('user@example.com', SECRET);
		expect(hash).toMatch(/^[0-9a-f]{16}$/);
		expect(hash).not.toContain('user');
	});
});
