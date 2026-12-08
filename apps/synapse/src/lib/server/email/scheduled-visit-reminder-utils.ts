const reminderDateFormatter = new Intl.DateTimeFormat('en-US', {
	timeZone: 'UTC',
	month: 'long',
	day: 'numeric',
	year: 'numeric'
});

export const SCHEDULED_VISIT_REMINDER_NOTIFICATION_TYPE = 'scheduled_visit_reminder';

export function formatReminderDate(dateString: string): string {
	const [year, month, day] = dateString.split('-').map(Number);
	return reminderDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

export function buildScheduledVisitReminderEntityIdForPerson(personId: string): string {
	return `scheduled_visit:person:${personId}`;
}

export function buildScheduledVisitReminderSubject(personName: string): string {
	return `[Synapse] 📅 Upcoming visit with ${personName} in one week`;
}

export const VISIT_TODAY_REMINDER_NOTIFICATION_TYPE = 'visit_today_reminder';

export function buildVisitTodayReminderEntityIdForPerson(personId: string): string {
	return `visit_today:person:${personId}`;
}

export function buildVisitTodayReminderSubject(personName: string): string {
	return `[Synapse] 🗓️ You have a visit with ${personName} today`;
}

/** The group member's visit page: the tap target of every visit push (relative, for the installed app). */
export function visitPath(personId: string): string {
	return `/visits/${personId}`;
}
