import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireApiKey = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
const mockGetDashboardSummary = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());

vi.mock('#lib/server/api/require-api-key.js', () => ({ requireApiKey: mockRequireApiKey }));
vi.mock('#lib/server/dashboard/summary.js', () => ({
	getDashboardSummary: mockGetDashboardSummary
}));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		warn: vi.fn<(...args: unknown[]) => void>(),
		error: vi.fn<(...args: unknown[]) => void>(),
		info: vi.fn<(...args: unknown[]) => void>(),
		debug: vi.fn<(...args: unknown[]) => void>()
	}
}));

import { GET } from './+server';

const expenseRow = { id: 'tx1', payee: 'Pharmacy', notes: 'Prescription', amount: 30 };
const budgetRow = { id: 'b1', amount: 500, category: { id: 'cat1', name: 'Groceries' } };

function get(path: string) {
	const url = new URL(`https://budget.example.com${path}`);
	return GET({ request: new Request(url), url, params: {} } as never);
}

beforeEach(() => {
	vi.clearAllMocks();
	mockRequireApiKey.mockResolvedValue({ ok: true, apiKeyId: 'key1', userId: 'user1' });
});

describe('GET /api/v1/dashboard', () => {
	it('drops expense and budget rows from the monthly summary', async () => {
		mockGetDashboardSummary.mockResolvedValue({
			mode: 'monthly',
			actualExpenses: [expenseRow],
			plannedExpenses: [budgetRow],
			actualExpensesTotal: 30,
			plannedExpensesTotal: 500
		});

		const response = await get('/api/v1/dashboard?mode=monthly&month=8&year=2026');

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			data: { mode: 'monthly', actualExpensesTotal: 30, plannedExpensesTotal: 500 }
		});
	});

	it('drops expense and budget rows from the yearly summary', async () => {
		mockGetDashboardSummary.mockResolvedValue({
			mode: 'yearly',
			actualExpenses: [expenseRow],
			allYearBudgets: [budgetRow],
			yearlyBudgets: [{ categoryId: 'cat1', amount: 6000 }],
			actualExpensesTotal: 30
		});

		const response = await get('/api/v1/dashboard?mode=yearly&year=2026');

		expect(await response.json()).toEqual({
			data: {
				mode: 'yearly',
				yearlyBudgets: [{ categoryId: 'cat1', amount: 6000 }],
				actualExpensesTotal: 30
			}
		});
	});
});
