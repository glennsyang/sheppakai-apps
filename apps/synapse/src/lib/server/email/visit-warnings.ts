import { loadGroupStatuses, type GroupMemberStatus } from '#lib/server/group-status.js';

import type { Db, NotificationJob } from '../notification-jobs/run-job';
import { visitPath } from './scheduled-visit-reminder-utils';
import { buildVisitWarningEmail } from './templates';
import {
	buildVisitWarningEntityId,
	buildVisitWarningSubject,
	formatVisitWarningDate,
	toVisitWarningStatus,
	type VisitWarningStatus
} from './visit-warning-utils';

type VisitWarningCandidate = {
	person: GroupMemberStatus['person'];
	user: GroupMemberStatus['owner'];
	lastVisitDate: string;
	warningStatus: VisitWarningStatus;
};

export async function loadVisitWarningCandidates(
	db: Db,
	today: string
): Promise<VisitWarningCandidate[]> {
	const members = await loadGroupStatuses(db, { today });
	return members.flatMap(({ person, owner, status, lastVisit }) => {
		const warningStatus = toVisitWarningStatus(status);
		return warningStatus && lastVisit
			? [{ person, user: owner, lastVisitDate: lastVisit.date, warningStatus }]
			: [];
	});
}

export const visitWarningJob: NotificationJob<VisitWarningCandidate> = {
	type: 'visit_warning',
	label: 'visit warnings',
	dedupe: { days: 7 },
	candidates: ({ db, clock }) => loadVisitWarningCandidates(db, clock.today),
	recipient: (candidate) => candidate.user,
	entityId: ({ person, warningStatus }) => buildVisitWarningEntityId(person.id, warningStatus),
	message: ({ person, user: owner, lastVisitDate, warningStatus }) => ({
		logSubject: buildVisitWarningSubject(person.name, warningStatus),
		email: buildVisitWarningEmail(
			owner.name,
			person.name,
			formatVisitWarningDate(lastVisitDate),
			warningStatus
		),
		push: {
			title: 'Synapse - Visit Warning',
			body:
				warningStatus === 'critical'
					? `Critical visit warning: ${person.name} needs a visit.`
					: `Visit warning: ${person.name} is due for a visit.`,
			url: visitPath(person.id)
		}
	})
};
