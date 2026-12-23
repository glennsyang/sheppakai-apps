import { BETTER_AUTH_BASE_URL } from '$app/env/private';
import { eq } from 'drizzle-orm';

import { getWeekOf } from '#lib/server/family-worship/family-worship.js';
import { addDaysToDateString } from '#lib/utils/date.js';

import { familyWorshipTopics, user } from '../db/schema';
import { hasTimePassed } from '../notification-jobs/clock';
import type { EmailContent } from '../notification-jobs/notifier';
import type { Db, NotificationJob } from '../notification-jobs/run-job';
import { buildLoggingReminderEmail, buildPlanningReminderEmail } from './templates';

const PLANNING_REMINDER_NOTIFICATION_TYPE = 'family_worship_planning_reminder';
const LOGGING_REMINDER_NOTIFICATION_TYPE = 'family_worship_logging_reminder';

const PLANNING_REMINDER_WEEKDAY = 1; // Monday
const PLANNING_REMINDER_TIME = '17:00';
const LOGGING_REMINDER_TIME = '09:00';

/** The entity is the week's Monday, so this allows one per user per week. */
const ONCE_PER_WEEK = { days: 7 };

type Owner = { id: string; email: string; name: string };

type WeekCandidate = {
	user: Owner;
	weekStart: string;
	topicTitle: string | null;
};

const FAMILY_WORSHIP_PATH = '/family-worship';

/** Absolute, for the email link; the push opens the path in the installed app. */
function familyWorshipUrl(): string {
	return new URL(FAMILY_WORSHIP_PATH, BETTER_AUTH_BASE_URL).href;
}

type FamilyWorshipReminderSpec = {
	logSubject: string;
	title: string;
	bodyWithTopic: (topicTitle: string) => string;
	bodyWithoutTopic: string;
	buildEmail: (name: string, topicTitle: string | null, familyWorshipUrl: string) => EmailContent;
};

function familyWorshipReminderMessage(
	spec: FamilyWorshipReminderSpec,
	{ user: owner, topicTitle }: WeekCandidate
) {
	return {
		logSubject: spec.logSubject,
		email: spec.buildEmail(owner.name, topicTitle, familyWorshipUrl()),
		push: {
			title: spec.title,
			body: topicTitle ? spec.bodyWithTopic(topicTitle) : spec.bodyWithoutTopic,
			url: FAMILY_WORSHIP_PATH
		}
	};
}

function familyWorshipUsers(db: Db): Owner[] {
	return db
		.selectDistinct({ id: user.id, email: user.email, name: user.name })
		.from(user)
		.innerJoin(familyWorshipTopics, eq(familyWorshipTopics.userId, user.id))
		.all();
}

export const planningReminderJob: NotificationJob<WeekCandidate> = {
	type: PLANNING_REMINDER_NOTIFICATION_TYPE,
	label: 'family worship planning reminders',
	dedupe: ONCE_PER_WEEK,
	candidates: ({ db, clock }) => {
		if (clock.weekday !== PLANNING_REMINDER_WEEKDAY) return [];
		if (!hasTimePassed(clock, PLANNING_REMINDER_TIME)) return [];
		return familyWorshipUsers(db).flatMap((owner) => {
			const week = getWeekOf(db, owner.id, clock.today);
			if (week.plannedTopic || week.session || week.skip) return [];
			return [
				{ user: owner, weekStart: week.weekStart, topicTitle: week.suggestion?.title ?? null }
			];
		});
	},
	recipient: (candidate) => candidate.user,
	entityId: ({ weekStart }) => weekStart,
	message: (candidate) =>
		familyWorshipReminderMessage(
			{
				logSubject: 'Planning Reminder',
				title: 'Synapse - Plan Family Worship',
				bodyWithTopic: (topicTitle) =>
					`This week isn't planned yet. Next in your Topic Queue: ${topicTitle}.`,
				bodyWithoutTopic: "This week isn't planned yet. Choose a topic for family worship.",
				buildEmail: buildPlanningReminderEmail
			},
			candidate
		)
};

/**
 * Checks the week holding yesterday, so on a Monday that is last week. Deduped by week: one
 * rescheduled after its reminder isn't reminded again.
 */
export const loggingReminderJob: NotificationJob<WeekCandidate> = {
	type: LOGGING_REMINDER_NOTIFICATION_TYPE,
	label: 'family worship logging reminders',
	dedupe: ONCE_PER_WEEK,
	candidates: ({ db, clock }) => {
		if (!hasTimePassed(clock, LOGGING_REMINDER_TIME)) return [];
		const yesterday = addDaysToDateString(clock.today, -1);
		return familyWorshipUsers(db).flatMap((owner) => {
			const week = getWeekOf(db, owner.id, yesterday);
			if (week.date !== yesterday || week.session || week.skip) return [];
			return [
				{ user: owner, weekStart: week.weekStart, topicTitle: week.plannedTopic?.title ?? null }
			];
		});
	},
	recipient: (candidate) => candidate.user,
	entityId: ({ weekStart }) => weekStart,
	message: (candidate) =>
		familyWorshipReminderMessage(
			{
				logSubject: 'Logging Reminder',
				title: 'Synapse - Log Family Worship',
				bodyWithTopic: (topicTitle) =>
					`No family worship session logged this week. Planned topic: ${topicTitle}.`,
				bodyWithoutTopic:
					'No family worship session logged this week. Log it, or mark it as a Skipped Week.',
				buildEmail: buildLoggingReminderEmail
			},
			candidate
		)
};
