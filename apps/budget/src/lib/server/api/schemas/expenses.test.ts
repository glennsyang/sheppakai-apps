import { describe, expect, it } from 'vitest';

import { apiCreateExpenseSchema } from './expenses';

describe('apiCreateExpenseSchema', () => {
	const valid = {
		amount: 42.5,
		payee: 'Grocery Store',
		notes: 'Weekly shop',
		date: '2026-08-12',
		categoryId: 'cat-1'
	};

	it('accepts a valid body', () => {
		expect(apiCreateExpenseSchema.safeParse(valid).success).toBe(true);
	});

	it('rejects a non-positive amount', () => {
		expect(apiCreateExpenseSchema.safeParse({ ...valid, amount: 0 }).success).toBe(false);
	});

	it('rejects a malformed date', () => {
		expect(apiCreateExpenseSchema.safeParse({ ...valid, date: '08/12/2026' }).success).toBe(false);
	});

	it('rejects an id field (server-generated)', () => {
		const result = apiCreateExpenseSchema.safeParse({ ...valid, id: 'client-supplied' });
		expect(result.success && !('id' in result.data)).toBe(true);
	});

	it('rejects a missing category', () => {
		expect(apiCreateExpenseSchema.safeParse({ ...valid, categoryId: '' }).success).toBe(false);
	});
});
