<script lang="ts">
	import type { UserRole } from '@sheppakai/shared/admin-user-schemas';

	import Select from './ui/Select.svelte';

	interface Props {
		id: string;
		value: UserRole;
		onchange: (role: UserRole) => void;
	}

	let { id, value, onchange }: Props = $props();

	const options: { value: UserRole; label: string }[] = [
		{ value: 'user', label: 'User' },
		{ value: 'admin', label: 'Admin' }
	];
</script>

<Select {id} name="role" {options} {value} {onchange} />
