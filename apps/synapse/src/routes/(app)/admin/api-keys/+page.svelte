<script lang="ts">
	import ApiKeysPage from '@sheppakai/admin-ui/ApiKeysPage.svelte';

	import { API_SCOPES } from '#lib/api-scopes.js';

	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ApiKeysPage {data} scopes={API_SCOPES} />
