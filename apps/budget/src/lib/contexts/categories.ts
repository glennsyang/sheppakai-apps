import { getContext, setContext } from 'svelte';

import type { Category } from '#lib/types.js';

const CATEGORIES_KEY = Symbol('categories');

type CategoriesContext = () => Category[];

/** Call once, in the `(app)` layout. */
export function setCategoriesContext(categories: Category[]): void {
	setContext(CATEGORIES_KEY, () => categories);
}

/** A getter for the current categories; throws when no parent set the context. */
export function getCategoriesContext(): CategoriesContext {
	const context = getContext<CategoriesContext>(CATEGORIES_KEY);

	if (!context) {
		throw new Error(
			'Categories context not found. Ensure setCategoriesContext() is called in a parent component.'
		);
	}

	return context;
}
