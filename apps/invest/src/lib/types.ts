import type { UserWithRole } from 'better-auth/plugins';
import type { Component } from 'svelte';

import type { auth } from '#lib/server/auth.js';
import type { sessionQueries } from '#lib/server/db/queries/index.js';

export type User = typeof auth.$Infer.Session.user;

export type AdminSessionSummary = Awaited<
	ReturnType<typeof sessionQueries.findSummariesByUserIds>
>[number];

export type UserWithSessions = UserWithRole & {
	envAdmin: boolean;
	sessions: AdminSessionSummary[];
};

export type SidebarData = {
	navMain: { title: string; url: string; icon?: Component }[];
	navSetup: {
		title: string;
		url: string;
		icon?: Component;
		adminOnly?: boolean;
	}[];
};
