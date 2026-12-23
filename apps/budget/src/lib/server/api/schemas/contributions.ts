import { contributionSchema } from '#lib/formSchemas/index.js';

export const apiCreateContributionSchema = contributionSchema.omit({ id: true, goalId: true });
