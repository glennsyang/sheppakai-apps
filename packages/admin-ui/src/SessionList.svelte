<script lang="ts">
	import StatusBadge from './table/StatusBadge.svelte';
	import type { AdminUser } from './users-load';

	let { sessions }: { sessions: AdminUser['sessions'] } = $props();

	const now = Date.now();

	const formatTime = (date: Date) =>
		date.toLocaleString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
</script>

{#if sessions.length === 0}
	<p class="text-muted-foreground py-6 text-center text-sm">No sessions.</p>
{:else}
	<ul class="divide-border border-border max-h-[50dvh] divide-y overflow-y-auto rounded-md border">
		{#each sessions as session (session.id)}
			{const active = $derived(session.expiresAt.getTime() > now)}
			<li class="flex items-center justify-between gap-3 px-3 py-2.5">
				<div class="min-w-0">
					<p class="truncate font-mono text-xs">{session.ipAddress || 'Unknown IP address'}</p>
					<p class="text-muted-foreground mt-0.5 text-xs">
						Signed in {formatTime(session.createdAt)}<br />
						{active ? 'Expires' : 'Expired'}
						{formatTime(session.expiresAt)}
					</p>
				</div>
				<StatusBadge label={active ? 'Active' : 'Expired'} tone={active ? 'neutral' : 'muted'} />
			</li>
		{/each}
	</ul>
{/if}
