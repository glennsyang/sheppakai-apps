<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';

	let { role, envAdmin = false }: { role: string; envAdmin?: boolean } = $props();

	const admin = $derived(envAdmin || role === 'admin');
</script>

<Badge
	variant={admin ? 'destructive' : 'outline'}
	title={envAdmin ? 'Admin via ADMIN_USER_IDS' : undefined}
>
	{admin ? 'admin' : role}
</Badge>
