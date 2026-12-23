import { navigating, page } from '$app/state';

import { classifyNavigation } from './navigation';

/** Local loads usually finish sooner, and a skeleton that flashes reads as a glitch. */
const SKELETON_DELAY_MS = 150;

/** Call during component initialisation: it registers an `$effect`. */
export function usePendingReload(delayMs: number = SKELETON_DELAY_MS) {
	let pending = $state(false);

	$effect(() => {
		if (classifyNavigation(navigating.to?.route.id, page.route.id) !== 'same-route') {
			pending = false;
			return;
		}

		const timer = setTimeout(() => {
			pending = true;
		}, delayMs);

		return () => {
			clearTimeout(timer);
			pending = false;
		};
	});

	return {
		get current() {
			return pending;
		}
	};
}
