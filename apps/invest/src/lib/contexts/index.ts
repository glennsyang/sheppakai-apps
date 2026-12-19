import type { revokeApiKeySchema } from '@sheppakai/shared/api-key-admin';
import { getContext, setContext } from 'svelte';
import type { SuperValidated } from 'sveltekit-superforms';
import type { z } from 'zod';

import type { banUserSchema, setPasswordSchema, setRoleSchema } from '#lib/formSchemas/index.js';

/**
 * Typed, symbol-keyed context helpers for one superforms form, so a parent page can hand
 * its form to the dialogs in each table row.
 */
function createFormContext<T extends Record<string, unknown>>(contextName: string) {
	const KEY = Symbol(contextName);

	return {
		set(value: SuperValidated<T>): void {
			setContext(KEY, value);
		},
		/** Throws when no parent set the context. */
		get(): SuperValidated<T> {
			const context = getContext<SuperValidated<T> | undefined>(KEY);
			if (!context) {
				throw new Error(
					`${contextName} context not found. Ensure the context is set in a parent component.`
				);
			}
			return context;
		}
	};
}

export const setUserRoleFormContext =
	createFormContext<z.infer<typeof setRoleSchema>>('setUserRoleForm');
export const setPasswordFormContext =
	createFormContext<z.infer<typeof setPasswordSchema>>('setPasswordForm');
export const banUserFormContext = createFormContext<z.infer<typeof banUserSchema>>('banUserForm');
export const revokeApiKeyFormContext =
	createFormContext<z.infer<typeof revokeApiKeySchema>>('revokeApiKeyForm');
