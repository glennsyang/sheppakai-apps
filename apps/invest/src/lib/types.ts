import type { Component } from 'svelte';

import type { auth } from '#lib/server/auth.js';

export type User = typeof auth.$Infer.Session.user;

export type SidebarData = {
	navMain: { title: string; url: string; icon?: Component }[];
	navSetup: {
		title: string;
		url: string;
		icon?: Component;
		adminOnly?: boolean;
	}[];
};
