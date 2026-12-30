import { onDestroy } from 'svelte';

/**
 * Wraps a callback so it does nothing once the component is gone. A form can be cancelled while its
 * request is still running, and its late answer must not close a dialog opened since. Call it while
 * the component is being created.
 */
export function whileMounted<Args extends unknown[]>(callback: (...args: Args) => void) {
	let mounted = true;
	onDestroy(() => {
		mounted = false;
	});
	return (...args: Args) => {
		if (mounted) callback(...args);
	};
}
