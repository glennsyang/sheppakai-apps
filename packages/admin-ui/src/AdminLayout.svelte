<script lang="ts">
	import { page } from '$app/state';
	import { cn } from '@sheppakai/shared/cn';
	import type { Snippet } from 'svelte';

	interface Props {
		subtitle: string;
		/** Pages only this app has, shown between Users and the API tabs. */
		extraTabs?: { href: string; label: string }[];
		class?: string;
		children: Snippet;
	}

	let { subtitle, extraTabs = [], class: className, children }: Props = $props();

	const tabs = $derived([
		{ href: '/admin/users', label: 'Users' },
		...extraTabs,
		{ href: '/admin/api-keys', label: 'API keys' },
		{ href: '/admin/api-logs', label: 'API logs' }
	]);
</script>

<div class={cn('mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-4 py-4 sm:py-6', className)}>
	<header>
		<h1 class="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Admin</h1>
		<p class="text-muted-foreground mt-1 text-sm">{subtitle}</p>
	</header>

	<nav aria-label="Admin sections">
		<ul class="flex flex-wrap items-center gap-x-5">
			{#each tabs as tab (tab.href)}
				{const active = $derived(page.url.pathname === tab.href)}
				<li>
					<a
						href={tab.href}
						aria-current={active ? 'page' : undefined}
						class={[
							'focus-visible:ring-ring/50 flex h-11 items-center border-b-2 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] md:h-9',
							active
								? 'border-foreground text-foreground'
								: 'text-muted-foreground hover:text-foreground border-transparent'
						]}
					>
						{tab.label}
					</a>
				</li>
			{/each}
		</ul>
	</nav>

	{@render children()}
</div>
