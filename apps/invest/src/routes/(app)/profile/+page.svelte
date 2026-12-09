<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { isPasskeySupported, passkeyErrorMessage } from '@sheppakai/shared/passkey-client';
	import { superForm } from 'sveltekit-superforms';

	import FormMessage from '#lib/components/FormMessage.svelte';
	import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
	import PageShell from '#lib/components/PageShell.svelte';
	import PushNotificationsSection from '#lib/components/PushNotificationsSection.svelte';
	import SettingsSection from '#lib/components/SettingsSection.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { PASSKEY_NAME_MAX } from '#lib/formSchemas/index.js';
	import { authClient } from '#lib/passkey-client.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Profile form
	// svelte-ignore state_referenced_locally
	const profileFormStore = superForm(data.profileForm, {
		onUpdate: ({ form }) => {
			if (form.message?.type === 'success') {
				isEditingProfile = false;
			}
		}
	});

	const {
		form: profileForm,
		errors: profileErrors,
		message: profileMessage,
		submitting: profileSubmitting,
		enhance: profileEnhance
	} = profileFormStore;

	// Password form
	// svelte-ignore state_referenced_locally
	const passwordFormStore = superForm(data.passwordForm, {
		resetForm: true,
		onUpdate: ({ form }) => {
			if (form.message?.type === 'success') {
				isEditingPassword = false;
			}
		}
	});

	const {
		form: passwordForm,
		errors: passwordErrors,
		message: passwordMessage,
		submitting: passwordSubmitting,
		enhance: passwordEnhance
	} = passwordFormStore;

	// Profile editing state
	let isEditingProfile = $state(false);
	let isEditingPassword = $state(false);

	// Derived values from data
	const userEmail = $derived(data.user?.email || '');
	const passwordUpdatedAt = $derived(data.passwordUpdatedAt || '');

	// Reset profile form
	function resetProfileForm() {
		$profileForm.name = data.user?.name || '';
		isEditingProfile = false;
	}

	// Reset password form
	function resetPasswordForm() {
		$passwordForm.currentPassword = '';
		$passwordForm.newPassword = '';
		$passwordForm.confirmPassword = '';
		isEditingPassword = false;
	}

	// ── Passkeys ────────────────────────────────────────────────────────────
	type Passkey = PageProps['data']['passkeys'][number];

	const addedFormat = new Intl.DateTimeFormat(undefined, {
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	});

	// `null` until the browser check runs, so the server render doesn't flash the
	// "doesn't support passkeys" note before hydration.
	let passkeySupported = $state<boolean | null>(null);
	let addingPasskey = $state(false);
	let passkeyStatus = $state<App.Superforms.Message | null>(null);
	let renamingId = $state<string | null>(null);
	let renameValue = $state('');
	let removeTarget = $state<Passkey | null>(null);
	let removing = $state(false);

	function passkeyLabel(passkey: Passkey) {
		return passkey.name ?? passkey.provider ?? 'Unnamed passkey';
	}

	// Browser-only: WebAuthn isn't available during SSR.
	$effect(() => {
		passkeySupported = isPasskeySupported();
	});

	async function addPasskey() {
		addingPasskey = true;
		passkeyStatus = null;
		try {
			const { error } = await authClient.passkey.addPasskey();
			if (error) {
				const text = passkeyErrorMessage(error);
				if (text) passkeyStatus = { type: 'error', text };
				return;
			}
			passkeyStatus = { type: 'success', text: 'Passkey added.' };
			await invalidateAll();
		} catch (err) {
			const text = passkeyErrorMessage(err);
			if (text) passkeyStatus = { type: 'error', text };
		} finally {
			addingPasskey = false;
		}
	}

	function startRename(passkey: Passkey) {
		renamingId = passkey.id;
		renameValue = passkey.name ?? passkey.provider ?? '';
		passkeyStatus = null;
	}
</script>

<svelte:head>
	<title>Profile</title>
</svelte:head>

{#snippet fieldError(message: string[] | undefined)}
	{#if message}
		<p class="text-destructive mt-1 text-xs">{message}</p>
	{/if}
{/snippet}

<PageShell title="Profile" subtitle="Your account details, password, passkeys and notifications">
	{#if data.loadError}
		<LoadErrorBanner message={data.loadError} />
	{/if}

	<div class="grid items-start gap-4 lg:grid-cols-2">
		<!-- Account: who you are and how you sign in with a password -->
		<div class="flex min-w-0 flex-col gap-4">
			<SettingsSection
				id="account-heading"
				title="Account"
				description="The name shown around the app."
			>
				{#snippet action()}
					{#if !isEditingProfile}
						<Button
							type="button"
							variant="outline"
							class="max-md:h-11"
							onclick={() => (isEditingProfile = true)}
						>
							Edit name
						</Button>
					{/if}
				{/snippet}

				<form method="POST" action="?/updateName" use:profileEnhance class="flex flex-col gap-4">
					{#if $profileMessage}
						<FormMessage type={$profileMessage.type} text={$profileMessage.text} />
					{/if}
					<dl class="divide-border divide-y text-sm">
						<div
							class="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-4 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)]"
						>
							<dt class="label-caps text-muted-foreground">
								{#if isEditingProfile}<label for="name">Name</label>{:else}Name{/if}
							</dt>
							<dd class="min-w-0 font-medium">
								{#if isEditingProfile}
									<Input
										id="name"
										name="name"
										type="text"
										autocomplete="given-name"
										bind:value={$profileForm.name}
										placeholder="Your first name"
										aria-invalid={$profileErrors.name ? 'true' : undefined}
									/>
									{@render fieldError($profileErrors.name)}
								{:else}
									{$profileForm.name || data.user?.name}
								{/if}
							</dd>
						</div>
						<div
							class="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-4 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)]"
						>
							<dt class="label-caps text-muted-foreground">Email</dt>
							<dd class="min-w-0 font-medium">
								<span class="break-all">{userEmail}</span>
								<span class="text-muted-foreground block text-xs font-normal">
									Your sign-in email can't be changed here.
								</span>
							</dd>
						</div>
					</dl>

					{#if isEditingProfile}
						<div class="flex gap-2">
							<Button type="submit" disabled={$profileSubmitting} aria-busy={$profileSubmitting}>
								{#if $profileSubmitting}<Spinner aria-hidden="true" />{/if}
								Save name
							</Button>
							<Button
								type="button"
								variant="ghost"
								onclick={resetProfileForm}
								disabled={$profileSubmitting}
							>
								Cancel
							</Button>
						</div>
					{/if}
				</form>
			</SettingsSection>

			<SettingsSection
				id="password-heading"
				title="Password"
				description={passwordUpdatedAt
					? `Last changed ${new Date(passwordUpdatedAt).toLocaleDateString('en-US', {
							month: 'short',
							day: 'numeric',
							year: 'numeric'
						})}.`
					: 'At least 12 characters.'}
			>
				{#snippet action()}
					{#if !isEditingPassword}
						<Button
							type="button"
							variant="outline"
							class="max-md:h-11"
							onclick={() => (isEditingPassword = true)}
						>
							Change password
						</Button>
					{/if}
				{/snippet}

				{#if isEditingPassword}
					<form
						method="POST"
						action="?/changePassword"
						use:passwordEnhance
						class="flex flex-col gap-4"
					>
						{#if $passwordMessage}
							<FormMessage type={$passwordMessage.type} text={$passwordMessage.text} />
						{/if}
						<div class="flex flex-col gap-2">
							<label for="currentPassword" class="text-sm font-medium">Current password</label>
							<Input
								id="currentPassword"
								name="currentPassword"
								type="password"
								autocomplete="current-password"
								bind:value={$passwordForm.currentPassword}
								aria-invalid={$passwordErrors.currentPassword ? 'true' : undefined}
								required
							/>
							{@render fieldError($passwordErrors.currentPassword)}
						</div>
						<div class="grid gap-4 sm:grid-cols-2 sm:items-end">
							<div class="flex flex-col gap-2">
								<label for="newPassword" class="text-sm font-medium">New password</label>
								<Input
									id="newPassword"
									name="newPassword"
									type="password"
									autocomplete="new-password"
									bind:value={$passwordForm.newPassword}
									aria-invalid={$passwordErrors.newPassword ? 'true' : undefined}
									required
								/>
								{@render fieldError($passwordErrors.newPassword)}
							</div>
							<div class="flex flex-col gap-2">
								<label for="confirmPassword" class="text-sm font-medium">
									Confirm new password
								</label>
								<Input
									id="confirmPassword"
									name="confirmPassword"
									type="password"
									autocomplete="new-password"
									bind:value={$passwordForm.confirmPassword}
									aria-invalid={$passwordErrors.confirmPassword ? 'true' : undefined}
									required
								/>
								{@render fieldError($passwordErrors.confirmPassword)}
							</div>
						</div>
						<div class="flex gap-2">
							<Button type="submit" disabled={$passwordSubmitting} aria-busy={$passwordSubmitting}>
								{#if $passwordSubmitting}<Spinner aria-hidden="true" />{/if}
								Change password
							</Button>
							<Button
								type="button"
								variant="ghost"
								onclick={resetPasswordForm}
								disabled={$passwordSubmitting}
							>
								Cancel
							</Button>
						</div>
					</form>
				{:else if $passwordMessage}
					<FormMessage type={$passwordMessage.type} text={$passwordMessage.text} />
				{/if}
			</SettingsSection>
		</div>

		<!-- Devices: per-device sign-in and alerts -->
		<div class="flex min-w-0 flex-col gap-4">
			<SettingsSection
				id="passkeys-heading"
				title="Passkeys"
				description="Sign in with Face ID, Touch ID or your device PIN instead of a password."
			>
				{#snippet action()}
					{#if passkeySupported}
						<Button
							type="button"
							variant="outline"
							class="max-md:h-11"
							disabled={addingPasskey}
							aria-busy={addingPasskey}
							onclick={addPasskey}
						>
							{#if addingPasskey}
								<Spinner aria-hidden="true" />
								Waiting for your device…
							{:else}
								<PlusIcon aria-hidden="true" />
								Add a passkey
							{/if}
						</Button>
					{/if}
				{/snippet}

				<div class="flex flex-col gap-3">
					{#if data.passkeysLoadError}
						<FormMessage type="error" text={data.passkeysLoadError} />
					{/if}
					{#if passkeyStatus}
						<FormMessage type={passkeyStatus.type} text={passkeyStatus.text} />
					{/if}

					{#if data.passkeys.length === 0 && !data.passkeysLoadError}
						<p class="text-muted-foreground text-sm">No passkeys yet.</p>
					{:else}
						<ul class="divide-border divide-y">
							{#each data.passkeys as passkey (passkey.id)}
								<li class="py-2.5 first:pt-0 last:pb-0">
									{#if renamingId === passkey.id}
										<form
											method="POST"
											action="?/renamePasskey"
											class="flex flex-wrap items-end gap-2"
											use:enhance={() =>
												async ({ result, update }) => {
													if (result.type === 'success') {
														renamingId = null;
														passkeyStatus = { type: 'success', text: 'Passkey renamed.' };
													} else {
														passkeyStatus = actionMessage(result, {
															success: 'Passkey renamed.',
															error: 'Could not rename that passkey. Please try again.'
														});
													}
													await update({ reset: false });
												}}
										>
											<input type="hidden" name="id" value={passkey.id} />
											<Label class="min-w-48 flex-1 flex-col items-start">
												<span class="font-semibold">Passkey name</span>
												<Input
													type="text"
													name="name"
													bind:value={renameValue}
													class="mt-1"
													required
													maxlength={PASSKEY_NAME_MAX}
													autocomplete="off"
												/>
											</Label>
											<Button type="submit">Save</Button>
											<Button type="button" variant="outline" onclick={() => (renamingId = null)}>
												Cancel
											</Button>
										</form>
									{:else}
										<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
											<div class="min-w-0">
												<p class="truncate text-sm font-medium">{passkeyLabel(passkey)}</p>
												{#if passkey.createdAt}
													<p class="text-muted-foreground text-xs tabular-nums">
														added {addedFormat.format(passkey.createdAt)}
													</p>
												{/if}
											</div>
											<div class="flex gap-1">
												<Button
													type="button"
													variant="ghost"
													size="sm"
													class="max-md:h-11"
													aria-label="Rename {passkeyLabel(passkey)}"
													onclick={() => startRename(passkey)}
												>
													Rename
												</Button>
												<Button
													type="button"
													variant="ghost"
													size="sm"
													class="text-destructive hover:text-destructive max-md:h-11"
													aria-label="Remove {passkeyLabel(passkey)}"
													onclick={() => {
														removeTarget = passkey;
														passkeyStatus = null;
													}}
												>
													Remove
												</Button>
											</div>
										</div>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}

					{#if passkeySupported === false}
						<p class="text-muted-foreground text-xs">This browser doesn't support passkeys.</p>
					{/if}
				</div>
			</SettingsSection>

			{#if data.vapidPublicKey}
				<PushNotificationsSection
					vapidPublicKey={data.vapidPublicKey}
					pushEndpoints={data.pushEndpoints}
					loadError={data.pushLoadError}
				/>
			{/if}
		</div>
	</div>
</PageShell>

<Dialog.Root
	open={removeTarget !== null}
	onOpenChange={(open) => {
		if (!open) removeTarget = null;
	}}
>
	<Dialog.Content class="sm:max-w-106.25">
		{#if removeTarget}
			<Dialog.Header>
				<Dialog.Title>Remove {passkeyLabel(removeTarget)}?</Dialog.Title>
				<Dialog.Description>
					It will stop signing you in. You can still sign in with your password and add it again
					later.
				</Dialog.Description>
			</Dialog.Header>
			<form
				method="POST"
				action="?/removePasskey"
				use:enhance={() => {
					removing = true;
					return async ({ result, update }) => {
						removing = false;
						passkeyStatus = actionMessage(result, {
							success: 'Passkey removed.',
							error: 'Could not remove that passkey. Please try again.'
						});
						removeTarget = null;
						await update();
					};
				}}
			>
				<input type="hidden" name="id" value={removeTarget.id} />
				<div class="flex gap-2">
					<Button type="submit" variant="destructive" disabled={removing} aria-busy={removing}>
						{removing ? 'Removing…' : 'Remove passkey'}
					</Button>
					<Button type="button" variant="outline" onclick={() => (removeTarget = null)}>
						Cancel
					</Button>
				</div>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
