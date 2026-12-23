import type { JournalEntryFormValues } from '#lib/schemas/journal.js';

import type { JournalEntryFields } from './journal-entry';

/** A blank location means "Home". */
export function toJournalEntryFields(data: JournalEntryFormValues): JournalEntryFields {
	return {
		date: data.date,
		content: data.content,
		location: data.location?.trim() || 'Home',
		weatherTemp: data.weatherTemp ?? null,
		weatherCondition: data.weatherCondition ?? null
	};
}
