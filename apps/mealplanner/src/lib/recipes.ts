import { parseIsoDate } from '#lib/dates.js';
import type { Suggestion, Recipe } from '#lib/types.js';

export function recipeAsSuggestion(recipe: Recipe): Suggestion {
	return {
		name: recipe.name,
		description: recipe.description,
		ingredients: recipe.ingredientsJson,
		steps: recipe.instructionsJson,
		prepTimeMinutes: recipe.prepTimeMinutes,
		servings: recipe.servings
	};
}

export function formatCookedOn(isoDate: string): string {
	const date = parseIsoDate(isoDate);
	return date
		? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
		: isoDate;
}
