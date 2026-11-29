import { apiDate, apiListLimit } from '@sheppakai/shared/api-query';
import { z } from 'zod';

import { TaskStateEnum } from '#lib/schemas/task.js';

export const apiCreateTaskSchema = z.object({
	title: z.string().min(1, 'Title is required').max(200, 'Title too long'),
	description: z.string().max(5000, 'Description too long').optional(),
	tags: z.array(z.string().min(1)).optional(),
	dueDate: apiDate.optional(),
	priority: z.number().int().min(1, 'Priority must be between 1 and 4').max(4),
	state: TaskStateEnum.default('new')
});

export const apiUpdateTaskSchema = z.object({
	title: z.string().min(1, 'Title is required').max(200, 'Title too long').optional(),
	description: z.string().max(5000, 'Description too long').nullable().optional(),
	tags: z.array(z.string().min(1)).nullable().optional(),
	dueDate: apiDate.nullable().optional(),
	priority: z.number().int().min(1, 'Priority must be between 1 and 4').max(4).optional(),
	state: TaskStateEnum.optional()
});

export const apiTaskListQuerySchema = z.object({
	state: TaskStateEnum.optional(),
	priority: z.coerce.number().int().min(1).max(4).optional(),
	limit: apiListLimit
});

export type ApiCreateTaskInput = z.infer<typeof apiCreateTaskSchema>;
export type ApiUpdateTaskInput = z.infer<typeof apiUpdateTaskSchema>;
