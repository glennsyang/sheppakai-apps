<script lang="ts">
	import UserActions from './UserActions.svelte';
	import type { AdminUser } from './users-load';

	interface Props {
		user: AdminUser;
		currentUserId: string;
		removalNote: string;
	}

	let { user, currentUserId, removalNote }: Props = $props();
</script>

{#if user.id === currentUserId}
	<span class="text-muted-foreground px-2 text-sm">you</span>
{:else}
	<UserActions {user} {removalNote} />
{/if}
