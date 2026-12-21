<script lang="ts">
	import { page } from '$app/state';

	import PageShell from '#lib/components/PageShell.svelte';

	let { children } = $props();

	const tabs = [
		{ href: '/admin/users', label: 'Users' },
		{ href: '/admin/settings', label: 'Settings' },
		{ href: '/admin/api-keys', label: 'API keys' },
		{ href: '/admin/api-logs', label: 'API logs' }
	];

	const currentPath = $derived(page.url.pathname);
</script>

<PageShell title="Admin" subtitle="Users, App settings and API access">
	<nav aria-label="Admin sections">
		<ul class="flex flex-wrap items-center gap-5">
			{#each tabs as tab (tab.href)}
				{const active = $derived(currentPath === tab.href)}
				<li>
					<a
						href={tab.href}
						aria-current={active ? 'page' : undefined}
						class={[
							'label-caps focus-visible:ring-ring/50 flex h-10 items-center border-b-[3px] whitespace-nowrap outline-none focus-visible:ring-[3px] md:h-8',
							active
								? 'border-rule text-foreground'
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
</PageShell>
