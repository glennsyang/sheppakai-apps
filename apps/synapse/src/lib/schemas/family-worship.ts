import { z } from 'zod';

import { addDaysToDateString } from '#lib/utils/date.js';

/** Wednesday (0 = Sunday … 6 = Saturday). */
export const DEFAULT_USUAL_WEEKDAY = 3;

export const WEEKDAY_NAMES = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
] as const;

export type PublicationLink = { label?: string; url: string };

export type TopicEntry = {
	id: string;
	title: string;
	description: string;
	notes: string | null;
	scriptureReferences: string | null;
	publicationLinks: PublicationLink[];
};

const optionalText = (max: number) => z.string().trim().max(max, 'Too long').default('');

const publicationLinkSchema = z.object({
	label: z.string().trim().max(200, 'Label is too long').default(''),
	url: z.url({ protocol: /^https?$/, message: 'Enter a valid web link (https://…)' })
});

export const topicSchema = z.object({
	title: z.string().trim().min(1, 'Title is required').max(200, 'Title is too long'),
	description: z
		.string()
		.trim()
		.min(1, 'Description is required')
		.max(2000, 'Description is too long'),
	notes: optionalText(5000),
	scriptureReferences: optionalText(1000),
	publicationLinks: z.array(publicationLinkSchema).max(20, 'Up to 20 links').default([])
});

export const updateTopicSchema = topicSchema.extend({
	id: z.string().trim().min(1, 'ID is required')
});

export const topicQueueOrderSchema = z.object({
	topicIds: z
		.string()
		.transform((value) => value.split(',').filter((id) => id.length > 0))
		.pipe(z.array(z.string()).min(1, 'The queue order is empty'))
});

export const usualWeekdaySchema = z.object({
	usualWeekday: z.coerce
		.number()
		.int('Choose a day of the week')
		.min(0, 'Choose a day of the week')
		.max(6, 'Choose a day of the week')
		.default(DEFAULT_USUAL_WEEKDAY)
});

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (use YYYY-MM-DD)');

export const weekSchema = z.object({ weekStart: localDate });

export const planWeekSchema = weekSchema.extend({
	topicId: z.string().trim().min(1, 'Choose a topic')
});

export const skipWeekSchema = weekSchema.extend({
	reason: optionalText(200)
});

export const rescheduleWeekSchema = weekSchema
	.extend({ date: localDate })
	.refine(({ weekStart, date }) => date >= weekStart && date <= addDaysToDateString(weekStart, 6), {
		path: ['date'],
		message: 'Choose a day in this week (Monday to Sunday)'
	});

/**
 * `confirmUnskip` and `nextWeekConflict` answer the server's follow-up questions (a Skipped Week,
 * or next week already holding another topic).
 */
export const sessionSchema = z.object({
	date: localDate,
	topicId: z.string().trim().min(1, 'Choose a topic'),
	note: optionalText(2000),
	confirmUnskip: z.boolean().default(false),
	continueNextWeek: z.boolean().default(false),
	nextWeekConflict: z.enum(['', 'replace', 'shift']).default('')
});

export const updateSessionSchema = sessionSchema.extend({
	id: z.string().trim().min(1, 'ID is required')
});

export type SessionEntry = {
	id: string;
	date: string;
	topicId: string;
	topicTitle: string;
	note: string | null;
};

export type TopicRef = { id: string; title: string };

export type PlannedWeekView = {
	weekStart: string;
	date: string;
	rescheduled: boolean;
	isCurrent: boolean;
	isPast: boolean;
	plannedTopic: TopicRef | null;
	session: SessionEntry | null;
	skip: { reason: string | null } | null;
	/** The top of the Topic Queue for an empty current or upcoming week; never stored. */
	suggestion: TopicRef | null;
};

export type ScheduledDay = Pick<PlannedWeekView, 'weekStart' | 'date' | 'rescheduled'>;

export type LogDefaults = { date: string; topicId: string | null };

export type FamilyWorshipCard = {
	state: 'done' | 'skipped' | 'planned' | 'suggested' | 'empty';
	topic: TopicRef | null;
	dayLabel: string;
	rescheduled: boolean;
	skipReason: string | null;
	logDefaults: LogDefaults;
	/** On a Monday the overdue week can be last week. */
	overdue: {
		missedDate: string;
		isThisWeek: boolean;
		logDefaults: LogDefaults;
	} | null;
};
