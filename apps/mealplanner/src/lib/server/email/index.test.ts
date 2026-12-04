import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
	send: vi.fn<(payload: { htmlContent: string }) => Promise<unknown>>()
}));

vi.mock('$app/env/private', () => ({
	BREVO_API_KEY: 'test-api-key',
	BREVO_FROM_ADDRESS: 'from@example.com'
}));

vi.mock('../logger', () => ({
	logger: { error: vi.fn<() => void>(), info: vi.fn<() => void>() }
}));

vi.mock('@getbrevo/brevo', () => ({
	BrevoClient: class {
		transactionalEmails = { sendTransacEmail: mockState.send };
	}
}));

import { sendPasswordResetEmail, sendWelcomeEmail } from './index';

function sentHtml(): string {
	const [{ htmlContent }] = mockState.send.mock.calls[0];
	return htmlContent;
}

describe('Mealplanner email colours', () => {
	beforeEach(() => {
		mockState.send.mockReset();
		mockState.send.mockResolvedValue({ messageId: 'email-id' });
	});

	it('uses the Meal Planner green colours for the welcome email header, button and link', async () => {
		await sendWelcomeEmail({
			to: 'new@example.com',
			name: 'New User',
			setPasswordUrl: 'https://app.example.com/reset-password/tok',
			signInUrl: 'https://app.example.com/sign-in'
		});

		const html = sentHtml();
		expect(html).toContain('linear-gradient(135deg, #4e9f88 0%, #1d625a 100%)');
		expect(html).toContain('linear-gradient(135deg, #287366 0%, #1d625a 100%)');
		expect(html).toContain('style="color: #287366;"');
		expect(html).not.toContain('#667eea');
		expect(html).not.toContain('#764ba2');
	});

	it('uses the Meal Planner green colours for the auth emails', async () => {
		await sendPasswordResetEmail('user@example.com', 'User', 'https://app.example.com/reset');

		const html = sentHtml();
		expect(html).toContain('linear-gradient(135deg, #4e9f88 0%, #1d625a 100%)');
		expect(html).toContain('linear-gradient(135deg, #287366 0%, #1d625a 100%)');
		expect(html).not.toContain('#667eea');
	});
});
