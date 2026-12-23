import type { Recipe } from '#lib/types.js';

export function toApiRecipe(recipe: Recipe) {
	const { ingredientsJson, instructionsJson, ...rest } = recipe;
	return { ...rest, ingredients: ingredientsJson, instructions: instructionsJson };
}
