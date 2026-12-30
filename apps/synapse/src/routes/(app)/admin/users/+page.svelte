<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import { toast } from 'svelte-sonner';

	import AdminUsersTable from '#lib/components/admin/AdminUsersTable.svelte';
	import CreateUserDialog from '#lib/components/admin/CreateUserDialog.svelte';
	import LoadErrorAlert from '#lib/components/shared/LoadErrorAlert.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let allowlistCommand = $state<string | null>(null);

	async function copyToClipboard(text: string) {
		await navigator.clipboard.writeText(text);
		toast.success('Copied to clipboard.');
	}
</script>

<svelte:head>
	<title>Users · Admin</title>
</svelte:head>

<LoadErrorAlert message={data.loadError} class="" />

<div class="flex justify-end">
	<CreateUserDialog
		formData={data.createUserForm}
		onAllowlistNeeded={(command) => (allowlistCommand = command)}
	/>
</div>

{#if allowlistCommand}
	<Card class="border-pen-warn bg-pen-warn/12 dark:border-pen-warn/30 dark:bg-pen-warn/18">
		<CardHeader>
			<CardTitle class="text-pen-warn dark:text-pen-warn">This user can't sign in yet</CardTitle>
		</CardHeader>
		<CardContent class="space-y-2">
			<p class="text-pen-warn dark:text-pen-warn text-sm">
				Their email isn't in <code>ALLOWED_EMAILS</code>, so no welcome email was sent. Run this
				command, wait for the app to restart, then use <strong>Send welcome email</strong> on their
				row.
			</p>
			<div class="flex gap-2">
				<Input
					readonly
					value={allowlistCommand}
					class="border-pen-warn bg-card text-pen-warn dark:border-pen-warn/30 dark:bg-pen-warn/18 dark:text-pen-warn font-mono text-sm"
				/>
				<Button
					type="button"
					variant="outline"
					onclick={() => allowlistCommand && copyToClipboard(allowlistCommand)}
				>
					<CopyIcon class="size-4" />
					Copy
				</Button>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				class="text-pen-warn dark:text-pen-warn"
				onclick={() => (allowlistCommand = null)}
			>
				Done
			</Button>
		</CardContent>
	</Card>
{/if}

<AdminUsersTable users={data.users} currentUserId={data.user.id} />
