import type { UserWithRole } from 'better-auth/plugins';
import type { Component } from 'svelte';

import type { auth } from '#lib/server/auth.js';
import type { sessionQueries } from '#lib/server/db/queries/index.js';

/** The signed-in user as better-auth returns it on `locals.user`. */
export type User = typeof auth.$Infer.Session.user;

/** A session row as shown on the admin users page: everything but the token. */
export type AdminSessionSummary = Awaited<
	ReturnType<typeof sessionQueries.findSummariesByUserIds>
>[number];

export type UserWithSessions = UserWithRole & {
	/** Listed in ADMIN_USER_IDS: an admin whatever `role` says. */
	envAdmin: boolean;
	sessions: AdminSessionSummary[];
};

export type SidebarData = {
	navMain: { title: string; url: string; icon?: Component }[];
	navSetup: {
		title: string;
		url: string;
		icon?: Component;
		/** Shown only when the layout's `isAdmin` is true. */
		adminOnly?: boolean;
	}[];
};
