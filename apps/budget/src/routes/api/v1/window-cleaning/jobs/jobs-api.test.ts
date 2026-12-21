import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireApiKey = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
const mockFindAll = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
const mockAddJob = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());

vi.mock('#lib/server/api/require-api-key.js', () => ({ requireApiKey: mockRequireApiKey }));
vi.mock('#lib/server/db/queries/index.js', () => ({
	windowCleaningJobQueries: { findAll: mockFindAll }
}));
vi.mock('#lib/server/window-cleaning/customers.js', () => ({ addJob: mockAddJob }));
vi.mock('#lib/server/api/audit-log', () => ({
	recordApiWrite: vi.fn<(...args: unknown[]) => Promise<void>>()
}));
vi.mock('#lib/server/logger.js', () => ({
	logger: {
		warn: vi.fn<(...args: unknown[]) => void>(),
		error: vi.fn<(...args: unknown[]) => void>(),
		info: vi.fn<(...args: unknown[]) => void>(),
		debug: vi.fn<(...args: unknown[]) => void>()
	}
}));

import { GET, POST } from './+server';

const customer = {
	id: 'cust1',
	name: 'Pat Doe',
	address: '1 Main St',
	unit: '4',
	buzzer: '1234',
	phone: '555-0100',
	email: 'pat@example.com',
	notes: 'Dog in yard',
	deletedAt: null,
	deletedBy: null
};
const job = { id: 'job1', jobDate: '2026-08-12', amount: 120, customerId: 'cust1', customer };

function get(path: string) {
	const url = new URL(`https://budget.example.com${path}`);
	return GET({ request: new Request(url), url, params: {} } as never);
}

beforeEach(() => {
	vi.clearAllMocks();
	mockRequireApiKey.mockResolvedValue({ ok: true, apiKeyId: 'key1', userId: 'user1' });
});

describe('GET /api/v1/window-cleaning/jobs', () => {
	it('returns each job with only the customer id and name', async () => {
		mockFindAll.mockResolvedValue([job]);

		const response = await get('/api/v1/window-cleaning/jobs');

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			data: [{ ...job, customer: { id: 'cust1', name: 'Pat Doe' } }]
		});
	});

	it('keeps a missing customer as null', async () => {
		mockFindAll.mockResolvedValue([{ ...job, customer: null }]);

		const response = await get('/api/v1/window-cleaning/jobs');

		expect(await response.json()).toEqual({ data: [{ ...job, customer: null }] });
	});
});

describe('POST /api/v1/window-cleaning/jobs', () => {
	it('returns the created job with only the customer id and name', async () => {
		mockAddJob.mockResolvedValue(job);
		const url = new URL('https://budget.example.com/api/v1/window-cleaning/jobs');
		const request = new Request(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ customerId: 'cust1', jobDate: '2026-08-12', amountCharged: 120 })
		});

		const response = await POST({ request, url, params: {} } as never);

		expect(response.status).toBe(201);
		expect(await response.json()).toEqual({
			data: { ...job, customer: { id: 'cust1', name: 'Pat Doe' } }
		});
	});
});
