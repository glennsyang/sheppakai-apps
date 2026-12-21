import { type APIRequestContext, type APIResponse, expect, test } from '@playwright/test';

const testUserEmail = process.env.E2E_USER_EMAIL;
const testUserPassword = process.env.E2E_USER_PASSWORD;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's YYYY-MM-DD in Pacific time, the app's day boundary. */
function pacificToday(): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
}

function addDays(date: string, days: number): string {
	return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** "Wed, Dec 16", as `formatDateMedium` shows it. */
function mediumLabel(date: string): string {
	return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/**
 * A day whose week will be overdue today: this week's Monday, or on a Monday, yesterday (last
 * week's Sunday, the one earlier week that still counts).
 */
function missedDay(today: string): { weekStart: string; date: string } {
	const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
	if (weekday === 1) {
		const yesterday = addDays(today, -1);
		return { weekStart: addDays(today, -7), date: yesterday };
	}
	const weekStart = addDays(today, -((weekday + 6) % 7));
	return { weekStart, date: weekStart };
}

/** Posts a Family Worship form action. A refusal answers with a 4xx status, not a 200. */
function postFamilyWorship(
	request: APIRequestContext,
	baseURL: string,
	action: string,
	form: Record<string, string>
) {
	return request.post(`/family-worship?/${action}`, {
		form,
		headers: { origin: new URL(baseURL).origin, accept: 'application/json' }
	});
}

async function expectActionSuccess(action: string, response: APIResponse) {
	const body = await response.text();
	expect(response.ok(), `${action}: ${response.status()} ${body}`).toBe(true);
	expect((JSON.parse(body) as { type: string }).type, `${action}: ${body}`).toBe('success');
}

async function familyWorshipAction(
	request: APIRequestContext,
	baseURL: string,
	action: string,
	form: Record<string, string>
) {
	await expectActionSuccess(action, await postFamilyWorship(request, baseURL, action, form));
}

test.describe('Family Worship overdue indicator', () => {
	test.skip(
		!testUserEmail || !testUserPassword,
		'Set E2E_USER_EMAIL and E2E_USER_PASSWORD in .env.test to run this spec.'
	);

	test('shows "Not logged yet" on the dashboard and the Family Worship page', async ({
		page,
		baseURL
	}) => {
		const origin = baseURL ?? 'http://localhost:5173';
		const { weekStart, date } = missedDay(pacificToday());

		await familyWorshipAction(page.request, origin, 'unskipWeek', { weekStart });
		const moved = await postFamilyWorship(page.request, origin, 'rescheduleWeek', {
			weekStart,
			date
		});
		test.skip(
			moved.status() === 409 && (await moved.text()).includes('week_has_session'),
			'The week already has a session, so it cannot be overdue.'
		);
		await expectActionSuccess('rescheduleWeek', moved);

		try {
			const missed = mediumLabel(date);

			await page.goto('/dashboard', { waitUntil: 'networkidle' });
			const section = page.getByRole('region', { name: 'Family Worship' });
			const logIt = section.getByRole('button', { name: 'Log it' });
			// "Log it" needs a topic to log; give an account with none one stable topic, reused by later runs.
			if (await logIt.isDisabled()) {
				await familyWorshipAction(page.request, origin, 'logTopic', {
					title: 'E2E overdue topic',
					description: 'Created by the overdue e2e spec'
				});
				await page.reload({ waitUntil: 'networkidle' });
			}
			await expect(section.getByText('Not logged yet')).toBeVisible();
			await expect(section.getByText(`Missed ${missed}`)).toBeVisible();

			const dialog = page.getByRole('dialog');
			// Retry the click in case it lands before hydration and does nothing.
			await expect(async () => {
				if (!(await dialog.isVisible())) await logIt.click();
				await expect(dialog).toBeVisible({ timeout: 1000 });
			}).toPass();
			await expect(dialog.locator('input[type="date"]')).toHaveValue(date);
			await page.keyboard.press('Escape');

			await page.goto('/family-worship', { waitUntil: 'networkidle' });
			await expect(page.getByText(`Not logged yet · missed ${missed}`)).toBeVisible();
		} finally {
			await familyWorshipAction(page.request, origin, 'clearReschedule', { weekStart });
		}
	});
});
