import { z } from 'zod';

import { parseIsoDate } from '#lib/dates.js';

export const weekStartDateSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format')
	.refine((value) => parseIsoDate(value)?.getDay() === 1, 'Week must start on a Monday');

const dayOfWeekSchema = z.coerce.number().int().min(0).max(6);

export const addMealPlanEntrySchema = z.object({
	weekStartDate: weekStartDateSchema,
	dayOfWeek: dayOfWeekSchema
});

export const removeMealPlanEntrySchema = z.object({
	entryId: z.string().min(1, 'Entry ID is required')
});

// Checked before JSON.parse so oversized bodies are never parsed.
const MAX_RECIPE_JSON_LENGTH = 20_000;

const ingredientSchema = z.object({
	name: z.string().max(200),
	quantity: z.string().max(50),
	unit: z.string().max(50)
});

// Empty arrays are valid: custom meals have no ingredients or instructions.
export const ingredientListSchema = z.array(ingredientSchema).max(50);
export const instructionListSchema = z.array(z.string().max(2000)).max(50);

// Shape only: stored rows may predate the bounds above.
export const storedIngredientListSchema = z.array(
	z.object({ name: z.string(), quantity: z.string(), unit: z.string() })
);
export const storedInstructionListSchema = z.array(z.string());

function jsonList<T extends z.ZodType>(schema: T) {
	return z
		.string()
		.max(MAX_RECIPE_JSON_LENGTH)
		.transform((raw, ctx) => {
			try {
				return JSON.parse(raw) as unknown;
			} catch {
				ctx.addIssue({ code: 'custom', message: 'Invalid JSON' });
				return z.NEVER;
			}
		})
		.pipe(schema);
}

// Separate because superforms rejects fields whose output is an array of objects.
export const ingredientsJsonSchema = jsonList(ingredientListSchema);
export const instructionsJsonSchema = jsonList(instructionListSchema);

export const saveRecipeSchema = z.object({
	name: z.string().min(1, 'Name is required').max(200),
	description: z.string().min(1, 'Description is required').max(2000),
	ingredientsJson: z
		.string()
		.min(1, 'Ingredients are required')
		.refine((raw) => ingredientsJsonSchema.safeParse(raw).success, 'Invalid ingredients'),
	instructionsJson: z
		.string()
		.min(1, 'Instructions are required')
		.refine((raw) => instructionsJsonSchema.safeParse(raw).success, 'Invalid instructions'),
	prepTimeMinutes: z.coerce.number().int().positive(),
	servings: z.coerce.number().int().positive()
});

export const saveAndAddSchema = saveRecipeSchema.extend(addMealPlanEntrySchema.shape);

export const addCustomMealSchema = z.object({
	name: z.string().min(1, 'Dinner name is required').max(200),
	notes: z.string().max(2000).optional().default(''),
	...addMealPlanEntrySchema.shape
});

// Model output and client-side JSON are untrusted. Bounds match saveAndAdd, so a suggestion that
// passes here can always be saved.
const wholePositive = z
	.number()
	.positive()
	.transform((n) => Math.max(1, Math.round(n)));

export const suggestionSchema = z.object({
	name: z.string().trim().min(1).max(200),
	description: z.string().trim().min(1).max(2000),
	ingredients: ingredientListSchema,
	steps: instructionListSchema,
	prepTimeMinutes: wholePositive,
	servings: wholePositive
});

export const suggestionListSchema = z.array(suggestionSchema);

/** One malformed item mustn't sink the whole response. */
export function pickValidSuggestions(raw: unknown): {
	suggestions: z.output<typeof suggestionSchema>[];
	rejected: number;
} {
	const items: unknown[] = Array.isArray(raw) ? raw : [];
	const suggestions = items.flatMap((item) => {
		const result = suggestionSchema.safeParse(item);
		return result.success ? [result.data] : [];
	});
	return { suggestions, rejected: items.length - suggestions.length };
}

export const suggestVariationsSchema = z.object({
	meal: z.string().trim().min(1, 'Dinner name is required').max(200, 'Dinner name too long')
});
