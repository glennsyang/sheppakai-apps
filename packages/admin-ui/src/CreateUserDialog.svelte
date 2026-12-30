<script lang="ts">
	import CopyIcon from '@lucide/svelte/icons/copy';
	import UserPlusIcon from '@lucide/svelte/icons/user-plus';

	import { copyText } from './copy-text';
	import CreateUserForm from './CreateUserForm.svelte';
	import Button from './ui/Button.svelte';
	import Dialog from './ui/Dialog.svelte';
	import Input from './ui/Input.svelte';

	let open = $state(false);
	let allowlistCommand = $state<string | null>(null);

	function openDialog() {
		allowlistCommand = null;
		open = true;
	}

	function oncreated(command: string | null) {
		allowlistCommand = command;
		if (!command) open = false;
	}

	async function copyCommand() {
		if (!allowlistCommand) return;
		await copyText(allowlistCommand, "Couldn't copy the command. Select it and copy it yourself.");
	}
</script>

<Button variant="primary" onclick={openDialog}>
	<UserPlusIcon />
	Add user
</Button>

<Dialog
	bind:open
	title={allowlistCommand ? "User created, but they can't sign in yet" : 'Add user'}
	description={
		allowlistCommand
			? "Their email isn't in the ALLOWED_EMAILS secret, so no welcome email was sent. Run this command:"
			: "They'll get a welcome email with a link to set their own password."
	}
>
	{#if allowlistCommand}
		<div class="flex flex-col gap-2 sm:flex-row">
			<Input
				readonly
				value={allowlistCommand}
				class="font-mono text-xs md:text-xs"
				aria-label="Command to allow this email"
			/>
			<Button variant="primary" onclick={copyCommand}>
				<CopyIcon />
				Copy
			</Button>
		</div>
		<p class="text-muted-foreground text-sm">
			Once the app has restarted, use <strong class="text-foreground">Send welcome email</strong> in
			the menu on their row.
		</p>
		<div class="flex justify-end">
			<Button variant="outline" onclick={() => (open = false)}>Done</Button>
		</div>
	{:else}
		<CreateUserForm {oncreated} oncancel={() => (open = false)} />
	{/if}
</Dialog>
