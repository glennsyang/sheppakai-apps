<script lang="ts">
	import { WELCOME_LINK_TTL_HOURS } from '@sheppakai/shared/admin-user-schemas';

	import BanUserForm from './BanUserForm.svelte';
	import ConfirmForm from './ConfirmForm.svelte';
	import SessionList from './SessionList.svelte';
	import SetPasswordForm from './SetPasswordForm.svelte';
	import SetRoleForm from './SetRoleForm.svelte';
	import Dialog from './ui/Dialog.svelte';
	import RowMenu from './ui/RowMenu.svelte';
	import type { AdminUser } from './users-load';

	let { user, removalNote }: { user: AdminUser; removalNote: string } = $props();

	// One dialog per row, filled when it opens, so a long list doesn't build every form up front.
	const dialogs = $derived({
		setRole: {
			title: 'Set role',
			description: `Change the role for ${user.email}.`
		},
		setPassword: {
			title: 'Set password',
			description: `Set a new password for ${user.email}. They'll be signed out everywhere, their passkeys are removed, and they get an email saying it changed.`
		},
		sendWelcomeEmail: {
			title: 'Send welcome email',
			description: `Send ${user.email} a welcome email with a new ${WELCOME_LINK_TTL_HOURS}-hour link to set their password?`
		},
		sessions: {
			title: 'Sessions',
			description: `Where ${user.email} has signed in.`
		},
		revokeSession: {
			title: 'Revoke sessions',
			description: `Sign ${user.email} out everywhere? They can sign in again.`
		},
		banUser: {
			title: 'Ban user',
			description: `Ban ${user.email}? They'll be signed out everywhere, can't sign in until unbanned, and their API keys stop working.`
		},
		unbanUser: {
			title: 'Unban user',
			description: `Unban ${user.email}? They'll be able to sign in again. Their API keys stay disabled.`
		},
		removeUser: {
			title: 'Remove user',
			description: `Permanently remove ${user.email}? ${removalNote} This can't be undone.`
		}
	});

	let active = $state<keyof typeof dialogs>('setRole');
	let open = $state(false);

	const field = $derived({ name: 'userId', value: user.id });

	function show(dialog: keyof typeof dialogs) {
		active = dialog;
		open = true;
	}

	const close = () => (open = false);
</script>

<RowMenu
	label={`Actions for ${user.email}`}
	items={[
		{
			label: 'Set role',
			onselect: () => show('setRole'),
			// Their access doesn't come from `role`, so there's nothing to set.
			disabledReason: user.envAdmin ? 'Admin via ADMIN_USER_IDS' : undefined
		},
		{ label: 'Set password', onselect: () => show('setPassword') },
		{ label: 'Send welcome email', onselect: () => show('sendWelcomeEmail') },
		{ label: 'View sessions', onselect: () => show('sessions') },
		{ label: 'Revoke sessions', onselect: () => show('revokeSession') },
		user.banned
			? { label: 'Unban', onselect: () => show('unbanUser') }
			: { label: 'Ban', onselect: () => show('banUser') },
		{ label: 'Remove', onselect: () => show('removeUser'), destructive: true }
	]}
/>

<Dialog bind:open {...dialogs[active]}>
	{#if active === 'setRole'}
		<SetRoleForm {user} onclose={close} />
	{:else if active === 'setPassword'}
		<SetPasswordForm userId={user.id} onclose={close} />
	{:else if active === 'banUser'}
		<BanUserForm userId={user.id} onclose={close} />
	{:else if active === 'sessions'}
		<SessionList sessions={user.sessions} />
	{:else if active === 'sendWelcomeEmail'}
		<ConfirmForm
			action="?/sendWelcomeEmail"
			{field}
			label="Send email"
			busyLabel="Sending…"
			fallbacks={{ success: 'Welcome email sent.', error: 'Failed to send welcome email.' }}
			onclose={close}
		/>
	{:else if active === 'revokeSession'}
		<ConfirmForm
			action="?/revokeSession"
			{field}
			label="Revoke sessions"
			busyLabel="Revoking…"
			destructive
			fallbacks={{ success: 'Sessions revoked.', error: 'Failed to revoke sessions.' }}
			onclose={close}
		/>
	{:else if active === 'unbanUser'}
		<ConfirmForm
			action="?/unbanUser"
			{field}
			label="Unban"
			busyLabel="Unbanning…"
			fallbacks={{ success: 'User unbanned.', error: 'Failed to unban user.' }}
			onclose={close}
		/>
	{:else}
		<ConfirmForm
			action="?/removeUser"
			{field}
			label="Remove"
			busyLabel="Removing…"
			destructive
			fallbacks={{ success: 'User removed.', error: 'Failed to remove user.' }}
			onclose={close}
		/>
	{/if}
</Dialog>
