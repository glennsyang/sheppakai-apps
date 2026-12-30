<script lang="ts">
	import ApiLogsPage from '@sheppakai/admin-ui/ApiLogsPage.svelte';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ApiLogsPage {data} />
