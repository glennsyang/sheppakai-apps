<script lang="ts">
	import { ModeWatcher } from 'mode-watcher';

	let { children } = $props();
</script>

<!-- Head script disabled: app.html runs a nonced copy so CSP doesn't block it. -->
<ModeWatcher disableHeadScriptInjection />
{@render children()}
