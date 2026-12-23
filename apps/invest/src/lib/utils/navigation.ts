/** No `$app/state` import, so it stays unit-testable. */

type NavigationKind = 'idle' | 'same-route' | 'cross-route';

/**
 * `undefined`: no navigation in flight. `null`: the target isn't a SvelteKit route, so cross-route.
 */
export function classifyNavigation(
	toRouteId: string | null | undefined,
	currentRouteId: string | null
): NavigationKind {
	if (toRouteId === undefined) {
		return 'idle';
	}

	return toRouteId === currentRouteId ? 'same-route' : 'cross-route';
}

export function matchNavUrl(path: string, urls: (string | undefined)[]): string | null {
	return (
		urls
			.filter((url): url is string => !!url && (path === url || path.startsWith(`${url}/`)))
			.sort((a, b) => b.length - a.length)[0] ?? null
	);
}
