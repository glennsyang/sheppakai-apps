import { addPantryItemSchema } from '#lib/schemas/pantry.js';

export const apiCreatePantryItemSchema = addPantryItemSchema;

export const apiUpdatePantryItemSchema = addPantryItemSchema
	.partial()
	.refine((patch) => Object.keys(patch).length > 0, 'Provide at least one field to update');
