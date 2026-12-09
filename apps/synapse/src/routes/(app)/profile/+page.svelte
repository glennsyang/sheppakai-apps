<script lang="ts">
	import { enhance as enhanceAction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { CircleAlert, CircleCheck, Pencil, Plus, Save, X } from '@lucide/svelte';
	import { actionMessage } from '@sheppakai/shared/action-message';
	import { isPasskeySupported, passkeyErrorMessage } from '@sheppakai/shared/passkey-client';
	import { superForm } from 'sveltekit-superforms';

	import PushNotificationsCard from '#lib/components/profile/PushNotificationsCard.svelte';
	import SettingsSection from '#lib/components/profile/SettingsSection.svelte';
	import LoadErrorAlert from '#lib/components/shared/LoadErrorAlert.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { authClient } from '#lib/passkey-client.js';
	import { PASSKEY_NAME_MAX } from '#lib/schemas/passkeys.js';
	import { formatTimestampShort } from '#lib/utils/date.js';
	import {
		convertVisitThresholdFromDays,
		convertVisitThresholdToDays
	} from '#lib/utils/visit-status.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type FormMessage =
		| string
		| {
				type?: string;
				text?: string;
		  }
		| null
		| undefined;

	function getMessageText(message: FormMessage): string {
		if (typeof message === 'string') {
			return message;
		}

		if (message && typeof message.text === 'string') {
			return message.text;
		}

		return '';
	}

	function isSuccessMessage(message: FormMessage): boolean {
		return typeof message === 'object' && message?.type === 'success';
	}

	// Profile form
	// svelte-ignore state_referenced_locally
	const profileFormStore = superForm(data.profileForm, {
		onUpdate: ({ form }) => {
			if (isSuccessMessage(form.message as FormMessage)) {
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
			if (isSuccessMessage(form.message as FormMessage)) {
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

	// Visit settings form
	// svelte-ignore state_referenced_locally
	const visitSettingsFormStore = superForm(data.visitSettingsForm, {
		onUpdate: ({ form }) => {
			if (isSuccessMessage(form.message as FormMessage)) {
				isEditingVisitSettings = false;
			}
		}
	});

	const {
		form: visitSettingsForm,
		errors: visitSettingsErrors,
		message: visitSettingsMessage,
		submitting: visitSettingsSubmitting,
		enhance: visitSettingsEnhance
	} = visitSettingsFormStore;

	// Dashboard goal settings form
	// svelte-ignore state_referenced_locally
	const dashboardGoalSettingsFormStore = superForm(data.dashboardGoalSettingsForm, {
		onUpdate: ({ form }) => {
			if (isSuccessMessage(form.message as FormMessage)) {
				isEditingDashboardGoals = false;
			}
		}
	});

	const {
		form: dashboardGoalSettingsForm,
		errors: dashboardGoalSettingsErrors,
		message: dashboardGoalSettingsMessage,
		submitting: dashboardGoalSettingsSubmitting,
		enhance: dashboardGoalSettingsEnhance
	} = dashboardGoalSettingsFormStore;

	// Morning digest settings form
	// svelte-ignore state_referenced_locally
	const morningDigestFormStore = superForm(data.morningDigestForm, {
		onUpdate: ({ form }) => {
			if (isSuccessMessage(form.message as FormMessage)) {
				isEditingMorningDigest = false;
			}
		}
	});

	const {
		form: morningDigestForm,
		errors: morningDigestErrors,
		message: morningDigestMessage,
		submitting: morningDigestSubmitting,
		enhance: morningDigestEnhance
	} = morningDigestFormStore;

	// Profile editing state
	let isEditingProfile = $state(false);
	let isEditingPassword = $state(false);
	let isEditingVisitSettings = $state(false);
	let isEditingDashboardGoals = $state(false);
	let isEditingMorningDigest = $state(false);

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

	function setVisitSettingsUnit(nextUnit: 'days' | 'months') {
		const currentUnit = $visitSettingsForm.thresholdUnit;
		if (nextUnit === currentUnit) {
			return;
		}

		const recentToOverdueInDays = convertVisitThresholdToDays(
			Number($visitSettingsForm.recentToOverdueValue),
			currentUnit
		);
		const overdueToCriticalInDays = convertVisitThresholdToDays(
			Number($visitSettingsForm.overdueToCriticalValue),
			currentUnit
		);

		$visitSettingsForm.thresholdUnit = nextUnit;
		$visitSettingsForm.recentToOverdueValue = convertVisitThresholdFromDays(
			Number.isFinite(recentToOverdueInDays)
				? recentToOverdueInDays
				: data.visitThresholds.recentToOverdueDays,
			nextUnit
		);
		$visitSettingsForm.overdueToCriticalValue = convertVisitThresholdFromDays(
			Number.isFinite(overdueToCriticalInDays)
				? overdueToCriticalInDays
				: data.visitThresholds.overdueToCriticalDays,
			nextUnit
		);
	}

	function resetVisitSettingsForm() {
		$visitSettingsForm.thresholdUnit = 'days';
		$visitSettingsForm.recentToOverdueValue = data.visitThresholds.recentToOverdueDays;
		$visitSettingsForm.overdueToCriticalValue = data.visitThresholds.overdueToCriticalDays;
		isEditingVisitSettings = false;
	}

	function resetDashboardGoalSettingsForm() {
		$dashboardGoalSettingsForm.meditationWeeklyGoal = data.dashboardGoals.meditationWeeklyGoal;
		$dashboardGoalSettingsForm.workoutGreenThreshold = data.dashboardGoals.workoutGreenThreshold;
		$dashboardGoalSettingsForm.workoutAmberThreshold = data.dashboardGoals.workoutAmberThreshold;
		isEditingDashboardGoals = false;
	}

	function resetMorningDigestForm() {
		$morningDigestForm.enabled = data.morningDigest.enabled;
		$morningDigestForm.sendTime = data.morningDigest.sendTime;
		isEditingMorningDigest = false;
	}

	// ── Passkeys ────────────────────────────────────────────────────────────
	type Passkey = PageProps['data']['passkeys'][number];

	// `null` until the browser check runs, so the server render doesn't flash the
	// "doesn't support passkeys" note before hydration.
	let passkeySupported = $state<boolean | null>(null);
	let addingPasskey = $state(false);
	let passkeyStatus = $state<{ type: 'success' | 'error'; text: string } | null>(null);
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

	const visitThresholdSummary = $derived.by(() => {
		const recentToOverdueInDays = convertVisitThresholdToDays(
			Number($visitSettingsForm.recentToOverdueValue),
			$visitSettingsForm.thresholdUnit
		);
		const overdueToCriticalInDays = convertVisitThresholdToDays(
			Number($visitSettingsForm.overdueToCriticalValue),
			$visitSettingsForm.thresholdUnit
		);

		return {
			recentToOverdueDays: Number.isFinite(recentToOverdueInDays)
				? recentToOverdueInDays
				: data.visitThresholds.recentToOverdueDays,
			overdueToCriticalDays: Number.isFinite(overdueToCriticalInDays)
				? overdueToCriticalInDays
				: data.visitThresholds.overdueToCriticalDays
		};
	});
</script>

<svelte:head><title>Profile</title></svelte:head>

{#snippet editButton(label: string, onclick: () => void, text = 'Edit')}
	<Button size="sm" variant="ghost" class="text-(--pen)" aria-label={label} {onclick}>
		<Pencil aria-hidden="true" />
		{text}
	</Button>
{/snippet}

{#snippet formStatus(message: FormMessage)}
	{#if message}
		<div
			class="mb-3 flex items-center gap-2 rounded-sm border p-2.5 {isSuccessMessage(message)
				? 'border-pen-fitness/35 bg-pen-fitness/12 text-pen-fitness'
				: 'border-destructive/35 bg-destructive/12 text-destructive'}"
			role={isSuccessMessage(message) ? 'status' : 'alert'}
		>
			{#if isSuccessMessage(message)}
				<CircleCheck class="size-4 shrink-0" aria-hidden="true" />
			{:else}
				<CircleAlert class="size-4 shrink-0" aria-hidden="true" />
			{/if}
			<span class="text-sm">{getMessageText(message)}</span>
		</div>
	{/if}
{/snippet}

{#snippet formButtons(submitting: boolean, onCancel: () => void, saveLabel = 'Save')}
	<div class="flex gap-2 pt-1">
		<Button type="submit" size="sm" disabled={submitting} aria-busy={submitting}>
			{#if submitting}
				<Spinner aria-hidden="true" />
			{:else}
				<Save aria-hidden="true" />
			{/if}
			{saveLabel}
		</Button>
		<Button type="button" size="sm" variant="outline" onclick={onCancel} disabled={submitting}>
			<X aria-hidden="true" />
			Cancel
		</Button>
	</div>
{/snippet}

{#snippet fieldError(error: string[] | undefined)}
	{#if error}
		<p class="text-destructive mt-1 text-sm">{error}</p>
	{/if}
{/snippet}

<div class="mx-auto w-full max-w-6xl">
	<LoadErrorAlert message={data.loadError} />
	<div class="ruled mb-8 pb-4">
		<h1 class="page-title" style="--pen: oklch(var(--color-teal))">Profile</h1>
		<p class="text-muted-foreground mt-2">Manage your account information and security settings</p>
	</div>

	<div class="grid items-start gap-x-12 gap-y-12 lg:grid-cols-2">
		<!-- Account: who you are and how you sign in -->
		<div class="min-w-0">
			<h2 class="ruled mb-5 pb-2 text-2xl font-black tracking-tight">Account</h2>
			<div class="space-y-9">
				<SettingsSection id="profile-info-h" title="Profile Information">
					{#snippet action()}
						{#if !isEditingProfile}
							{@render editButton('Edit name', () => (isEditingProfile = true))}
						{/if}
					{/snippet}

					<form method="POST" action="?/updateName" use:profileEnhance>
						{@render formStatus($profileMessage)}
						<dl class="settings-rows">
							<div>
								<dt>
									{#if isEditingProfile}
										<Label for="name">Name</Label>
									{:else}
										Name
									{/if}
								</dt>
								<dd>
									{#if isEditingProfile}
										<Input
											id="name"
											name="name"
											type="text"
											bind:value={$profileForm.name}
											placeholder="Enter your first name"
											autocomplete="name"
											aria-invalid={$profileErrors.name ? 'true' : undefined}
										/>
										{@render fieldError($profileErrors.name)}
									{:else}
										{$profileForm.name || data.user?.name}
									{/if}
								</dd>
							</div>
							<div>
								<dt>Email Address</dt>
								<dd>
									<span class="break-all">{userEmail}</span>
									<span class="text-muted-foreground block text-xs font-normal">
										Email address cannot be changed
									</span>
								</dd>
							</div>
						</dl>
						{#if isEditingProfile}
							<div class="mt-3">
								{@render formButtons($profileSubmitting, resetProfileForm)}
							</div>
						{/if}
					</form>
				</SettingsSection>

				<SettingsSection id="password-h" title="Password">
					{#snippet action()}
						{#if !isEditingPassword}
							{@render editButton(
								'Change Password',
								() => (isEditingPassword = true),
								'Change Password'
							)}
						{/if}
					{/snippet}

					{#if isEditingPassword}
						<form method="POST" action="?/changePassword" use:passwordEnhance class="space-y-3">
							{@render formStatus($passwordMessage)}
							<div>
								<Label for="currentPassword" class="mb-1.5 block">Current Password</Label>
								<Input
									id="currentPassword"
									name="currentPassword"
									type="password"
									autocomplete="current-password"
									bind:value={$passwordForm.currentPassword}
									placeholder="Enter your current password"
									aria-invalid={$passwordErrors.currentPassword ? 'true' : undefined}
									required
								/>
								{@render fieldError($passwordErrors.currentPassword)}
							</div>
							<div class="grid gap-3 sm:grid-cols-2 sm:items-end">
								<div>
									<Label for="newPassword" class="mb-1.5 block">New Password</Label>
									<Input
										id="newPassword"
										name="newPassword"
										type="password"
										autocomplete="new-password"
										bind:value={$passwordForm.newPassword}
										placeholder="Enter your new password"
										aria-invalid={$passwordErrors.newPassword ? 'true' : undefined}
										required
									/>
									{@render fieldError($passwordErrors.newPassword)}
								</div>
								<div>
									<Label for="confirmPassword" class="mb-1.5 block">Confirm New Password</Label>
									<Input
										id="confirmPassword"
										name="confirmPassword"
										type="password"
										autocomplete="new-password"
										bind:value={$passwordForm.confirmPassword}
										placeholder="Confirm your new password"
										aria-invalid={$passwordErrors.confirmPassword ? 'true' : undefined}
										required
									/>
									{@render fieldError($passwordErrors.confirmPassword)}
								</div>
							</div>
							{@render formButtons($passwordSubmitting, resetPasswordForm, 'Change Password')}
						</form>
					{:else}
						{@render formStatus($passwordMessage)}
						<dl class="settings-rows">
							<div>
								<dt>Last updated</dt>
								<dd class="tabular-nums">
									{passwordUpdatedAt
										? new Date(passwordUpdatedAt).toLocaleDateString()
										: 'Not recorded'}
								</dd>
							</div>
						</dl>
					{/if}
				</SettingsSection>

				<SettingsSection
					id="passkeys-h"
					title="Passkeys"
					description="Sign in with Face ID, Touch ID or your device PIN instead of a password."
				>
					{#snippet action()}
						{#if passkeySupported}
							<Button
								type="button"
								size="sm"
								variant="ghost"
								class="text-(--pen)"
								disabled={addingPasskey}
								aria-busy={addingPasskey}
								onclick={addPasskey}
							>
								{#if addingPasskey}
									<Spinner aria-hidden="true" />
									Waiting for your device…
								{:else}
									<Plus aria-hidden="true" />
									Add a passkey
								{/if}
							</Button>
						{/if}
					{/snippet}

					<LoadErrorAlert message={data.passkeysLoadError} class="" />

					{#if passkeyStatus}
						{@render formStatus(passkeyStatus)}
					{/if}

					{#if data.passkeys.length === 0 && !data.passkeysLoadError}
						<p class="text-muted-foreground text-sm">No passkeys yet.</p>
					{:else}
						<ul class="divide-rule divide-y">
							{#each data.passkeys as passkey (passkey.id)}
								<li class="py-2">
									{#if renamingId === passkey.id}
										<form
											method="POST"
											action="?/renamePasskey"
											class="flex flex-wrap items-end gap-2"
											use:enhanceAction={() =>
												async ({ result, update }) => {
													if (result.type === 'success') {
														renamingId = null;
														passkeyStatus = { type: 'success', text: 'Passkey renamed.' };
													} else {
														passkeyStatus = {
															type: 'error',
															text: actionMessage(result, {
																success: 'Passkey renamed.',
																error: 'Could not rename that passkey. Please try again.'
															}).text
														};
													}
													await update({ reset: false });
												}}
										>
											<input type="hidden" name="id" value={passkey.id} />
											<Label class="block min-w-48 flex-1">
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
											<Button type="submit" size="sm">Save</Button>
											<Button
												type="button"
												size="sm"
												variant="outline"
												onclick={() => (renamingId = null)}
											>
												Cancel
											</Button>
										</form>
									{:else}
										<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
											<div class="min-w-0 flex-1">
												<p class="truncate text-sm font-semibold">{passkeyLabel(passkey)}</p>
												{#if passkey.createdAt}
													<p class="text-muted-foreground text-xs">
														added {formatTimestampShort(passkey.createdAt)}
													</p>
												{/if}
											</div>
											<div class="flex items-center gap-1">
												<Button
													type="button"
													size="sm"
													variant="ghost"
													aria-label="Rename {passkeyLabel(passkey)}"
													onclick={() => startRename(passkey)}
												>
													Rename
												</Button>
												<Button
													type="button"
													size="sm"
													variant="ghost"
													class="text-destructive hover:text-destructive"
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
						<p class="text-muted-foreground mt-2 text-sm">This browser doesn't support passkeys.</p>
					{/if}
				</SettingsSection>
			</div>
		</div>

		<!-- Preferences: how Synapse behaves and reaches you -->
		<div class="lg:border-rule min-w-0 lg:border-l lg:pl-12">
			<h2 class="ruled mb-5 pb-2 text-2xl font-black tracking-tight">Preferences</h2>
			<div class="space-y-9">
				<SettingsSection id="visit-settings-h" title="Visit Thresholds" pen="pink">
					{#snippet action()}
						{#if !isEditingVisitSettings}
							{@render editButton('Edit visit thresholds', () => (isEditingVisitSettings = true))}
						{/if}
					{/snippet}

					<form method="POST" action="?/updateVisitSettings" use:visitSettingsEnhance>
						{@render formStatus($visitSettingsMessage)}
						{#if isEditingVisitSettings}
							<div class="space-y-3">
								<p class="text-muted-foreground text-sm">
									Customize when a person becomes overdue and critical based on days since the last
									visit.
								</p>

								<div class="flex items-center gap-2">
									<Label class="text-sm font-medium">Unit</Label>
									<div class="inline-flex rounded-md border p-1">
										<Button
											type="button"
											size="sm"
											variant={$visitSettingsForm.thresholdUnit === 'days' ? 'default' : 'ghost'}
											aria-pressed={$visitSettingsForm.thresholdUnit === 'days'}
											onclick={() => setVisitSettingsUnit('days')}
										>
											Days
										</Button>
										<Button
											type="button"
											size="sm"
											variant={$visitSettingsForm.thresholdUnit === 'months' ? 'default' : 'ghost'}
											aria-pressed={$visitSettingsForm.thresholdUnit === 'months'}
											onclick={() => setVisitSettingsUnit('months')}
										>
											Months
										</Button>
									</div>
									<input
										type="hidden"
										name="thresholdUnit"
										bind:value={$visitSettingsForm.thresholdUnit}
									/>
								</div>

								<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
									<div>
										<Label for="recentToOverdueValue" class="mb-1.5 block">
											Recent to Overdue ({$visitSettingsForm.thresholdUnit})
										</Label>
										<Input
											id="recentToOverdueValue"
											name="recentToOverdueValue"
											type="number"
											inputmode="decimal"
											step={$visitSettingsForm.thresholdUnit === 'months' ? '0.01' : '1'}
											bind:value={$visitSettingsForm.recentToOverdueValue}
											aria-invalid={$visitSettingsErrors.recentToOverdueValue ? 'true' : undefined}
											required
										/>
										{@render fieldError($visitSettingsErrors.recentToOverdueValue)}
									</div>
									<div>
										<Label for="overdueToCriticalValue" class="mb-1.5 block">
											Overdue to Critical ({$visitSettingsForm.thresholdUnit})
										</Label>
										<Input
											id="overdueToCriticalValue"
											name="overdueToCriticalValue"
											type="number"
											inputmode="decimal"
											step={$visitSettingsForm.thresholdUnit === 'months' ? '0.01' : '1'}
											bind:value={$visitSettingsForm.overdueToCriticalValue}
											aria-invalid={$visitSettingsErrors.overdueToCriticalValue
												? 'true'
												: undefined}
											required
										/>
										{@render fieldError($visitSettingsErrors.overdueToCriticalValue)}
									</div>
								</div>

								<p class="text-muted-foreground text-xs">
									Saved as {visitThresholdSummary.recentToOverdueDays} days and
									{visitThresholdSummary.overdueToCriticalDays} days.
								</p>

								{@render formButtons($visitSettingsSubmitting, resetVisitSettingsForm)}
							</div>
						{:else}
							<dl class="settings-rows">
								<div>
									<dt>Recent to Overdue</dt>
									<dd class="tabular-nums">
										{data.visitThresholds.recentToOverdueDays} days
										<span class="text-muted-foreground font-normal">
											(~{convertVisitThresholdFromDays(
												data.visitThresholds.recentToOverdueDays,
												'months'
											)} months)
										</span>
									</dd>
								</div>
								<div>
									<dt>Overdue to Critical</dt>
									<dd class="tabular-nums">
										{data.visitThresholds.overdueToCriticalDays} days
										<span class="text-muted-foreground font-normal">
											(~{convertVisitThresholdFromDays(
												data.visitThresholds.overdueToCriticalDays,
												'months'
											)} months)
										</span>
									</dd>
								</div>
							</dl>
						{/if}
					</form>
				</SettingsSection>

				<SettingsSection id="dashboard-goals-h" title="Dashboard Goals">
					{#snippet action()}
						{#if !isEditingDashboardGoals}
							{@render editButton('Edit dashboard goals', () => (isEditingDashboardGoals = true))}
						{/if}
					{/snippet}

					<form
						method="POST"
						action="?/updateDashboardGoalSettings"
						use:dashboardGoalSettingsEnhance
					>
						{@render formStatus($dashboardGoalSettingsMessage)}
						{#if isEditingDashboardGoals}
							<div class="space-y-3">
								<p class="text-muted-foreground text-sm">
									Customize the meditation weekly goal and the workout pace thresholds shown on your
									dashboard.
								</p>

								<div class="sm:max-w-[calc(50%-0.375rem)]">
									<Label for="meditationWeeklyGoal" class="mb-1.5 block">
										Meditation weekly goal (sessions/week)
									</Label>
									<Input
										id="meditationWeeklyGoal"
										name="meditationWeeklyGoal"
										type="number"
										inputmode="numeric"
										step="1"
										min="1"
										bind:value={$dashboardGoalSettingsForm.meditationWeeklyGoal}
										aria-invalid={$dashboardGoalSettingsErrors.meditationWeeklyGoal
											? 'true'
											: undefined}
										required
									/>
									{@render fieldError($dashboardGoalSettingsErrors.meditationWeeklyGoal)}
								</div>

								<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
									<div>
										<Label for="workoutGreenThreshold" class="mb-1.5 block">
											On-pace threshold (sessions/4 weeks)
										</Label>
										<Input
											id="workoutGreenThreshold"
											name="workoutGreenThreshold"
											type="number"
											inputmode="numeric"
											step="1"
											min="1"
											bind:value={$dashboardGoalSettingsForm.workoutGreenThreshold}
											aria-invalid={$dashboardGoalSettingsErrors.workoutGreenThreshold
												? 'true'
												: undefined}
											required
										/>
										{@render fieldError($dashboardGoalSettingsErrors.workoutGreenThreshold)}
									</div>
									<div>
										<Label for="workoutAmberThreshold" class="mb-1.5 block">
											Below-pace threshold (sessions/4 weeks)
										</Label>
										<Input
											id="workoutAmberThreshold"
											name="workoutAmberThreshold"
											type="number"
											inputmode="numeric"
											step="1"
											min="0"
											bind:value={$dashboardGoalSettingsForm.workoutAmberThreshold}
											aria-invalid={$dashboardGoalSettingsErrors.workoutAmberThreshold
												? 'true'
												: undefined}
											required
										/>
										{@render fieldError($dashboardGoalSettingsErrors.workoutAmberThreshold)}
									</div>
								</div>

								<p class="text-muted-foreground text-xs">
									At or above the on-pace threshold shows green, below it shows amber, and at or
									below the below-pace threshold shows red.
								</p>

								{@render formButtons(
									$dashboardGoalSettingsSubmitting,
									resetDashboardGoalSettingsForm
								)}
							</div>
						{:else}
							<dl class="settings-rows">
								<div>
									<dt>Meditation weekly goal</dt>
									<dd class="tabular-nums">
										{data.dashboardGoals.meditationWeeklyGoal} session{data.dashboardGoals
											.meditationWeeklyGoal === 1
											? ''
											: 's'}/week
									</dd>
								</div>
								<div>
									<dt>Workout pace thresholds</dt>
									<dd class="tabular-nums">
										<span class="text-pen-fitness"
											>{data.dashboardGoals.workoutGreenThreshold}+ green</span
										>
										<span class="text-muted-foreground" aria-hidden="true">·</span>
										<span class="text-pen-warn">
											{data.dashboardGoals.workoutAmberThreshold}–{data.dashboardGoals
												.workoutGreenThreshold - 1} amber
										</span>
										<span class="text-muted-foreground" aria-hidden="true">·</span>
										<span class="text-destructive">
											below {data.dashboardGoals.workoutAmberThreshold} red
										</span>
									</dd>
								</div>
							</dl>
						{/if}
					</form>
				</SettingsSection>

				<SettingsSection id="morning-digest-h" title="Morning Digest">
					{#snippet action()}
						{#if !isEditingMorningDigest}
							{@render editButton('Edit morning digest', () => (isEditingMorningDigest = true))}
						{/if}
					{/snippet}

					<form method="POST" action="?/updateMorningDigestSettings" use:morningDigestEnhance>
						{@render formStatus($morningDigestMessage)}
						{#if isEditingMorningDigest}
							<div class="space-y-3">
								<p class="text-muted-foreground text-sm">
									One push each morning with your agenda, tasks due, tonight's dinner, bills due
									this week and overdue visits. Empty sections are left out.
								</p>

								<label class="flex items-center gap-2 text-sm font-medium">
									<Checkbox
										id="morningDigestEnabled"
										name="enabled"
										bind:checked={$morningDigestForm.enabled}
									/>
									Send the morning digest
								</label>

								<div>
									<Label for="morningDigestSendTime" class="mb-1.5 block">
										Send time (Pacific)
									</Label>
									<Input
										id="morningDigestSendTime"
										name="sendTime"
										type="time"
										bind:value={$morningDigestForm.sendTime}
										class="w-40"
										aria-invalid={$morningDigestErrors.sendTime ? 'true' : undefined}
										required
									/>
									{@render fieldError($morningDigestErrors.sendTime)}
								</div>

								{@render formButtons($morningDigestSubmitting, resetMorningDigestForm)}
							</div>
						{:else}
							<dl class="settings-rows">
								<div>
									<dt>Status</dt>
									<dd class="tabular-nums">
										{data.morningDigest.enabled
											? `On, sent at ${data.morningDigest.sendTime} Pacific`
											: 'Off'}
									</dd>
								</div>
							</dl>
						{/if}
					</form>
				</SettingsSection>

				{#if data.vapidPublicKey}
					<PushNotificationsCard
						vapidPublicKey={data.vapidPublicKey}
						pushEndpoints={data.pushEndpoints}
					/>
				{/if}
			</div>
		</div>
	</div>
</div>

<Dialog.Root
	open={removeTarget !== null}
	onOpenChange={(open) => {
		if (!open) removeTarget = null;
	}}
>
	<Dialog.Content aria-label="Remove passkey">
		{#if removeTarget}
			<div class="space-y-4">
				<Dialog.Title class="text-xl font-bold tracking-tight">
					Remove {passkeyLabel(removeTarget)}?
				</Dialog.Title>
				<Dialog.Description>
					It will stop signing you in. You can still sign in with your password and add it again
					later.
				</Dialog.Description>
				<form
					method="POST"
					action="?/removePasskey"
					class="flex gap-2"
					use:enhanceAction={() => {
						removing = true;
						return async ({ result, update }) => {
							removing = false;
							passkeyStatus =
								result.type === 'success'
									? { type: 'success', text: 'Passkey removed.' }
									: {
											type: 'error',
											text: actionMessage(result, {
												success: 'Passkey removed.',
												error: 'Could not remove that passkey. Please try again.'
											}).text
										};
							removeTarget = null;
							await update();
						};
					}}
				>
					<input type="hidden" name="id" value={removeTarget.id} />
					<Button type="submit" variant="destructive" disabled={removing} aria-busy={removing}>
						{removing ? 'Removing…' : 'Remove passkey'}
					</Button>
					<Button type="button" variant="outline" onclick={() => (removeTarget = null)}>
						Cancel
					</Button>
				</form>
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<style>
	/* Read-only settings, ruled like planner entries: label left, value right. */
	.settings-rows > div {
		display: grid;
		grid-template-columns: minmax(0, 7.5rem) minmax(0, 1fr);
		gap: 0.25rem 1rem;
		align-items: baseline;
		padding-block: 0.5rem;
		border-bottom: 1px solid var(--rule);
	}
	.settings-rows > div:first-child {
		padding-top: 0;
	}
	.settings-rows > div:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	.settings-rows dt {
		font-size: 0.875rem;
		color: var(--muted-foreground);
	}
	.settings-rows dd {
		font-size: 0.875rem;
		font-weight: 700;
		min-width: 0;
	}
	@media (width >= 40rem) {
		.settings-rows > div {
			grid-template-columns: minmax(0, 10rem) minmax(0, 1fr);
		}
	}
	@media (width < 24rem) {
		.settings-rows > div {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
