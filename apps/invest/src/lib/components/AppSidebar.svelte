<script lang="ts">
	import { page } from '$app/state';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';

	import type { SidebarData, User } from '#lib';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import { matchNavUrl } from '#lib/utils/navigation.js';

	import NavMain from './NavMain.svelte';
	import NavSecondary from './NavSecondary.svelte';
	import NavUser from './NavUser.svelte';

	interface Props {
		sidebarData: SidebarData;
		user: User;
		isAdmin: boolean;
	}

	let { sidebarData, user, isAdmin, ...restProps }: Props = $props();

	// Longest matching nav URL wins.
	let activeUrl = $derived(
		matchNavUrl(
			page.url.pathname,
			[...sidebarData.navMain, ...sidebarData.navSetup].map((item) => item.url)
		)
	);
</script>

<Sidebar.Root collapsible="icon" variant="inset" {...restProps}>
	<Sidebar.Header>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton class="data-[slot=sidebar-menu-button]:p-1.5!">
					{#snippet child({ props })}
						<a href="/" data-sveltekit-preload-data="hover" {...props}>
							<span
								class="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-md"
							>
								<ChartLineIcon class="size-3.5!" />
							</span>
							<span class="text-[0.9375rem] font-semibold tracking-tight">Sheppakai Invest</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
	</Sidebar.Header>
	<Sidebar.Content>
		<NavMain items={sidebarData.navMain} {activeUrl} />
		<NavSecondary title="Setup" items={sidebarData.navSetup} {isAdmin} {activeUrl} />
	</Sidebar.Content>
	<Sidebar.Footer>
		<NavUser {user} />
	</Sidebar.Footer>
</Sidebar.Root>
