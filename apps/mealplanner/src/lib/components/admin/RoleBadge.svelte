<script lang="ts">
	let { role, envAdmin = false }: { role: string; envAdmin?: boolean } = $props();

	const admin = $derived(envAdmin || role === 'admin');
</script>

<span
	class="marker {admin ? 'ink-blue' : 'ink-soft'}"
	title={envAdmin ? 'Admin via ADMIN_USER_IDS' : undefined}
>
	{admin ? 'admin' : role}
</span>
