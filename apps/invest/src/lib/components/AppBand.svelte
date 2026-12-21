<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import CircleUserIcon from '@lucide/svelte/icons/circle-user';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import ShieldIcon from '@lucide/svelte/icons/shield';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { signOutWithPush } from '@sheppakai/shared/push-sign-out';
	import { toggleMode } from 'mode-watcher';

	import type { SidebarData, User } from '#lib';
	import { SIGN_OUT_ROUTE } from '#lib/auth-routes.js';
	import BrandMark from '#lib/components/BrandMark.svelte';
	import PublicationStamp from '#lib/components/PublicationStamp.svelte';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import type { Publication } from '#lib/daily-update.js';
	import { matchNavUrl } from '#lib/utils/navigation.js';

	// The rail-green band across the top of every app page: wordmark, the sections, the one
	// primary action and the user menu. Phones keep the wordmark and the action; the bottom
	// tab bar carries the sections there.

	interface Props {
		sidebarData: SidebarData;
		user: User;
		isAdmin: boolean;
		/** `undefined` when it couldn't be read: the stamp is left out. */
		publication: Publication | null | undefined;
	}

	let { sidebarData, user, isAdmin, publication }: Props = $props();

	let activeUrl = $derived(
		matchNavUrl(
			page.url.pathname,
			[...sidebarData.navMain, ...sidebarData.navSetup].map((item) => item.url).concat('/profile')
		)
	);

	let signOutForm = $state<HTMLFormElement>();
</script>

<header
	class="bg-band text-band-foreground sticky top-0 z-30 pt-[env(safe-area-inset-top)] print:static"
>
	<div
		class="mx-auto flex min-h-14 max-w-7xl items-center gap-8 px-4 py-2 sm:px-6 md:h-16 md:py-0 lg:px-8"
	>
		<div class="flex min-w-0 flex-col gap-1">
			<BrandMark href="/dashboard" />
			{#if publication !== undefined}
				<PublicationStamp {publication} class="text-[0.625rem] leading-snug xl:hidden" />
			{/if}
		</div>

		<nav aria-label="Sections" class="hidden h-full md:block">
			<ul class="flex h-full items-stretch gap-6 text-[0.9375rem] font-medium">
				{#each sidebarData.navMain as item (item.url)}
					{const active = $derived(activeUrl === item.url)}
					<li class="flex">
						<a
							href={item.url}
							aria-current={active ? 'page' : undefined}
							class={[
								'focus-visible:ring-band-foreground/60 flex items-center border-b-[3px] pt-[3px] outline-none focus-visible:ring-2 focus-visible:ring-inset',
								active
									? 'border-band-foreground text-band-foreground'
									: 'text-band-muted hover:text-band-foreground border-transparent'
							]}
						>
							{item.title}
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="ms-auto flex items-center gap-2">
			{#if publication !== undefined}
				<PublicationStamp
					{publication}
					class="me-4 hidden max-w-[16rem] text-right text-[0.6875rem] leading-snug xl:block"
				/>
			{/if}
			<a
				href="/transactions?add=trade"
				class="bg-band-foreground text-band focus-visible:ring-band-foreground/60 inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-sm font-semibold outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-(--band) md:h-9"
			>
				<PlusIcon class="size-4" aria-hidden="true" />
				<span class="sr-only sm:not-sr-only">Add transaction</span>
			</a>

			<DropdownMenu.Root>
				<DropdownMenu.Trigger
					class="text-band-muted hover:text-band-foreground hover:bg-band-accent focus-visible:ring-band-foreground/60 hidden size-9 items-center justify-center rounded-sm outline-none focus-visible:ring-2 md:inline-flex"
				>
					<CircleUserIcon class="size-5" aria-hidden="true" />
					<span class="sr-only">Account menu for {user.name || user.email}</span>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" sideOffset={8} class="min-w-60">
					<DropdownMenu.Label class="font-normal">
						<span class="block truncate font-medium">{user.name || 'Signed in'}</span>
						<span class="text-muted-foreground block truncate text-xs">{user.email}</span>
					</DropdownMenu.Label>
					<DropdownMenu.Separator />
					<DropdownMenu.Item onclick={() => goto('/profile')}>
						<CircleUserIcon />
						Profile
					</DropdownMenu.Item>
					{#if isAdmin}
						{#each sidebarData.navSetup as item (item.url)}
							<DropdownMenu.Item onclick={() => goto(item.url)}>
								<ShieldIcon />
								{item.title}
							</DropdownMenu.Item>
						{/each}
					{/if}
					<DropdownMenu.Item onclick={toggleMode}>
						<SunIcon class="dark:hidden" />
						<MoonIcon class="hidden dark:block" />
						<span class="dark:hidden">Dark mode</span>
						<span class="hidden dark:inline">Light mode</span>
					</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item onclick={() => signOutForm?.requestSubmit()}>
						<LogOutIcon />
						Sign out
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
			<form
				bind:this={signOutForm}
				method="POST"
				action={SIGN_OUT_ROUTE}
				use:enhance={signOutWithPush}
				hidden
			></form>
		</div>
	</div>
</header>
