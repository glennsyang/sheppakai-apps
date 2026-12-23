import { windowCleaningCustomerSchema } from '#lib/formSchemas/index.js';

export const apiCreateWindowCleaningCustomerSchema = windowCleaningCustomerSchema.omit({
	id: true
});

export const apiUpdateWindowCleaningCustomerSchema = windowCleaningCustomerSchema.omit({
	id: true
});
