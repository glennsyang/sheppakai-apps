<script lang="ts">
	import { navigating } from '$app/state';

	import { SIGN_IN_ROUTE } from '#lib/auth-routes.js';
	import BrandMark from '#lib/components/BrandMark.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';

	// The sign-in load can stall on a Fly cold start; show it's working.
	const signingIn = $derived(navigating.to?.url.pathname === SIGN_IN_ROUTE);

	const areas = [
		{
			name: 'Portfolio',
			text: 'Value, today’s change, total return and dividends in CAD, across every account.'
		},
		{
			name: 'Transactions',
			text: 'Buys, sells and dividends entered by hand; holdings and average cost follow.'
		},
		{ name: 'Watchlist', text: 'Securities you are thinking of buying, with a target price.' },
		{ name: 'Alerts', text: 'An email and a push when a security reaches your price.' }
	];
</script>

<svelte:head>
	<title>Sheppakai Invest</title>
</svelte:head>

<div class="flex min-h-dvh flex-col">
	<header
		class="bg-band text-band-foreground flex h-14 items-center justify-between px-4 pt-[env(safe-area-inset-top)] sm:px-6"
	>
		<BrandMark />
		<div class="flex items-center gap-1">
			<ThemeToggle class="text-band-muted hover:text-band-foreground hover:bg-band-accent" />
			<Button href={SIGN_IN_ROUTE} variant="outline" disabled={signingIn} aria-busy={signingIn}>
				{#if signingIn}
					<Spinner aria-hidden="true" />
				{/if}
				Sign in
			</Button>
		</div>
	</header>

	<main class="flex flex-1 items-center px-4 py-12 sm:px-6">
		<div
			class="mx-auto grid w-full max-w-5xl gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-center"
		>
			<div class="max-w-xl">
				<h1
					class="text-[2.5rem] leading-[1.02] font-bold tracking-[-0.02em] text-balance [font-stretch:78%] sm:text-[3.5rem]"
				>
					Every account’s stocks and ETFs, valued in CAD.
				</h1>
				<p class="text-muted-foreground mt-4 max-w-md text-base text-pretty">
					TSX and US holdings across TFSA, RRSP and non-registered accounts, priced once a day after
					the close.
				</p>
				<Button
					href={SIGN_IN_ROUTE}
					size="lg"
					class="mt-8"
					disabled={signingIn}
					aria-busy={signingIn}
				>
					{#if signingIn}
						<Spinner aria-hidden="true" />
					{/if}
					Sign in
				</Button>
			</div>

			<dl class="border-rule divide-border divide-y border-t-2">
				{#each areas as area (area.name)}
					<div class="grid gap-1 py-4 sm:grid-cols-[8rem_1fr] sm:gap-4">
						<dt class="label-caps pt-0.5">{area.name}</dt>
						<dd class="text-muted-foreground text-sm">{area.text}</dd>
					</div>
				{/each}
			</dl>
		</div>
	</main>
</div>
