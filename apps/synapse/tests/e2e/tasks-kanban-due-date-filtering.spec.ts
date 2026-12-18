import { expect, type Page, test } from '@playwright/test';

const testUserEmail = process.env.E2E_USER_EMAIL;
const testUserPassword = process.env.E2E_USER_PASSWORD;

test.describe('tasks kanban due date filtering', () => {
	test.skip(
		!testUserEmail || !testUserPassword,
		'Set E2E_USER_EMAIL and E2E_USER_PASSWORD in .env.test to run this spec.'
	);

	async function navigateToKanbanBoard(page: Page): Promise<void> {
		await page.goto('/tasks?tab=kanban', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Tasks' }).first()).toBeVisible();
		await expect(page.getByRole('tab', { name: 'Kanban' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
	}

	async function openFilters(page: Page): Promise<void> {
		const filterButton = page.getByLabel('Toggle task filters');
		// Retry the click in case it lands before hydration and does nothing.
		await expect(async () => {
			if ((await filterButton.getAttribute('aria-expanded')) !== 'true') {
				await filterButton.click();
			}
			await expect(filterButton).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
		}).toPass();
		await expect(page.locator('#tasks-filter-bar')).toBeVisible();
	}

	async function openDueDateFilter(page: Page): Promise<void> {
		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();
		await expect(page.getByPlaceholder('Search due date filters...')).toBeVisible();
	}

	// Each toggle navigates from the current URL, so wait for it to land before the next click.
	async function toggleDueDateOption(page: Page, name: string, value: string): Promise<void> {
		const before = new URL(page.url()).searchParams.get('dueDate')?.split(',') ?? [];
		await page.getByRole('option', { name }).click();
		await expect(async () => {
			const after = new URL(page.url()).searchParams.get('dueDate')?.split(',') ?? [];
			expect(after.includes(value)).toBe(!before.includes(value));
		}).toPass();
	}

	test('displays due date filter in filter bar when filters are opened', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);

		const dueDateFilter = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await expect(dueDateFilter).toBeVisible();
	});

	test('shows due date filter options when opened', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);
		await openDueDateFilter(page);

		await expect(page.getByRole('option', { name: 'Overdue' })).toBeVisible();
		await expect(page.getByRole('option', { name: 'Due Today' })).toBeVisible();
		await expect(page.getByRole('option', { name: 'Upcoming' })).toBeVisible();
	});

	test('can select and deselect due date filters', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);
		await openDueDateFilter(page);

		await toggleDueDateOption(page, 'Due Today', 'today');

		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();

		await expect(
			page.getByRole('button', { name: 'Remove due date filter Due Today' })
		).toBeVisible();

		await expect(page).toHaveURL(/dueDate=today/);

		await openDueDateFilter(page);
		await toggleDueDateOption(page, 'Due Today', 'today');
		await dueDateFilterButton.click();

		await expect(
			page.getByRole('button', { name: 'Remove due date filter Due Today' })
		).not.toBeVisible();

		await expect(page).not.toHaveURL(/dueDate=today/);
	});

	test('can select multiple due date filters', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);
		await openDueDateFilter(page);

		await toggleDueDateOption(page, 'Overdue', 'overdue');
		await toggleDueDateOption(page, 'Due Today', 'today');

		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();

		await expect(
			page.getByRole('button', { name: 'Remove due date filter Overdue' })
		).toBeVisible();
		await expect(
			page.getByRole('button', { name: 'Remove due date filter Due Today' })
		).toBeVisible();

		await expect(page).toHaveURL(/dueDate=overdue%2Ctoday|dueDate=today%2Coverdue/);

		await expect(dueDateFilterButton).toContainText('2 due date filters selected');
	});

	test('can clear all due date filters at once', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);
		await openDueDateFilter(page);

		await toggleDueDateOption(page, 'Overdue', 'overdue');
		await toggleDueDateOption(page, 'Upcoming', 'upcoming');

		await page.getByRole('option', { name: 'Clear due date filters' }).click();

		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();

		await expect(
			page.getByRole('button', { name: 'Remove due date filter Overdue' })
		).not.toBeVisible();
		await expect(
			page.getByRole('button', { name: 'Remove due date filter Upcoming' })
		).not.toBeVisible();

		await expect(page).not.toHaveURL(/dueDate=/);

		await expect(dueDateFilterButton).toContainText('Due date');
	});

	test('can remove individual due date filter badges', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);
		await openDueDateFilter(page);

		await toggleDueDateOption(page, 'Overdue', 'overdue');
		await toggleDueDateOption(page, 'Due Today', 'today');

		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();

		await page.getByRole('button', { name: 'Remove due date filter Overdue' }).click();

		await expect(
			page.getByRole('button', { name: 'Remove due date filter Overdue' })
		).not.toBeVisible();
		await expect(
			page.getByRole('button', { name: 'Remove due date filter Due Today' })
		).toBeVisible();

		await expect(page).toHaveURL(/dueDate=today/);
		await expect(page).not.toHaveURL(/overdue/);
	});

	test('due date filter integrates with other filters', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);

		await page.getByPlaceholder('Search title or description').fill('test task');
		await expect(page).toHaveURL(/keyword=test\+task/);

		await openDueDateFilter(page);
		await toggleDueDateOption(page, 'Due Today', 'today');

		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();

		await expect(page).toHaveURL(/keyword=test\+task/);
		await expect(page).toHaveURL(/dueDate=today/);

		await expect(
			page.getByRole('button', { name: 'Remove due date filter Due Today' })
		).toBeVisible();
	});

	test('filter state persists on page refresh', async ({ page }) => {
		await navigateToKanbanBoard(page);
		await openFilters(page);
		await openDueDateFilter(page);

		await toggleDueDateOption(page, 'Upcoming', 'upcoming');

		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();

		await page.reload();
		await expect(page.getByRole('heading', { name: 'Tasks' }).first()).toBeVisible();

		await expect(page).toHaveURL(/dueDate=upcoming/);

		await openFilters(page);
		await expect(
			page.getByRole('button', { name: 'Remove due date filter Upcoming' })
		).toBeVisible();
	});

	test('filter button highlights when due date filters are active', async ({ page }) => {
		await navigateToKanbanBoard(page);

		const filterButton = page.getByLabel('Toggle task filters');

		await openFilters(page);
		await openDueDateFilter(page);

		await toggleDueDateOption(page, 'Due Today', 'today');

		const dueDateFilterButton = page.getByRole('combobox').filter({ hasText: 'Due date' });
		await dueDateFilterButton.click();

		await filterButton.click();

		await expect(filterButton).toHaveClass(/border-pen-tasks/);
	});
});
