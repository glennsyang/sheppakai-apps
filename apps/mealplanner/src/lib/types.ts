import type { z } from 'zod';

import type { suggestionSchema } from '#lib/schemas/mealPlan.js';

export interface PantryItem {
	id: string;
	userId: string | null;
	name: string;
	quantity: number | null;
	unit: string | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface ShoppingListItem {
	id: string;
	weekStartDate: string;
	name: string;
	quantity: number | null;
	unit: string | null;
	aisle: string;
	checked: boolean;
	manual: boolean;
}

export interface Ingredient {
	name: string;
	quantity: string;
	unit: string;
}

export type Suggestion = z.output<typeof suggestionSchema>;

export type RecipeSource = 'suggested' | 'custom' | 'imported';

export interface Recipe {
	id: string;
	userId: string | null;
	name: string;
	description: string;
	ingredientsJson: Ingredient[];
	instructionsJson: string[];
	prepTimeMinutes: number;
	servings: number;
	source: RecipeSource;
	rating: number | null;
	sourceUrl: string | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface RecipeListItem extends Recipe {
	lastCookedOn: string | null;
}

export interface RecipeCook {
	id: string;
	recipeId: string;
	userId: string | null;
	cookedOn: string;
	notes: string;
	createdAt: Date;
	updatedAt: Date;
}

export interface MealPlan {
	id: string;
	userId: string | null;
	weekStartDate: string;
	createdAt: Date;
	updatedAt: Date;
}

export interface MealPlanEntry {
	id: string;
	mealPlanId: string;
	dayOfWeek: number;
	recipeId: string;
	createdAt: Date;
	updatedAt: Date;
}

export interface MealPlanEntryWithRecipe {
	entry: MealPlanEntry;
	recipe: Recipe;
}

export const DAY_LABELS = [
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday',
	'Sunday'
] as const;
