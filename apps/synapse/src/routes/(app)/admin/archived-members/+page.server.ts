import { eq } from 'drizzle-orm';
import { message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { unarchivePersonSchema } from '#lib/schemas/visits.js';
import { assertAdmin, requireAdmin } from '#lib/server/actions/auth-guard.js';
import { invalidForm } from '#lib/server/actions/form-responses.js';
import { getDb } from '#lib/server/db/index.js';
import { people } from '#lib/server/db/schema/index.js';
import { withTimestampsForUpdate } from '#lib/server/db/utils.js';
import { loadArchivedMembers } from '#lib/server/group-status.js';
import { logger } from '#lib/server/logger.js';

import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	// Layout and page loads run in parallel, so the layout's guard isn't enough here.
	assertAdmin(locals);

	try {
		return { archivedPeople: await loadArchivedMembers(getDb()) };
	} catch (err) {
		logger.error('Failed to load Archived Members', err);
		return {
			archivedPeople: [],
			loadError: 'Failed to load Archived Members. Please try refreshing the page.'
		};
	}
};

export const actions = {
	unarchivePerson: requireAdmin(async ({ request }) => {
		const form = await superValidate(request, zod4(unarchivePersonSchema));

		if (!form.valid) {
			return invalidForm(form, 'Group member ID is required');
		}

		const { personId } = form.data;

		try {
			const db = getDb();

			await db
				.update(people)
				.set({ isArchived: false, archivedAt: null, ...withTimestampsForUpdate() })
				.where(eq(people.id, personId));

			logger.info('Person unarchived', { personId });
		} catch (err) {
			logger.error('Failed to unarchive person', err);
			return message(
				form,
				{ type: 'error', text: 'Failed to unarchive group member' },
				{ status: 500 }
			);
		}

		return message(form, { type: 'success', text: 'Group member unarchived.' });
	})
} satisfies Actions;
