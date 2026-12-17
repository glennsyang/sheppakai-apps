import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import { sessionSchema } from '#lib/schemas/family-worship.js';
import { logMealSchema } from '#lib/schemas/fitness.js';
import { getUser } from '#lib/server/actions/auth-guard.js';
import { getDashboardGoalsForUser } from '#lib/server/dashboard-goal-settings.js';
import { buildDateRanges, buildKeepUpItems } from '#lib/server/dashboard/agenda-stats.js';
import {
	buildActivityFeed,
	buildAgendaCompletionTrend,
	buildCountByDateMap,
	buildDaysSinceLastWorkout,
	buildFamilyWorshipCard,
	buildMeditationCountByDate,
	buildTaskStats,
	buildTodayAgendaSummary,
	buildTodayMeals,
	buildUpcomingVisits,
	buildVisitHealth,
	emptyDashboardReturn,
	sumCountsByDate,
	type UpcomingNextVisitRow
} from '#lib/server/dashboard/builders.js';
import { runDashboardQueries } from '#lib/server/dashboard/queries.js';
import { getDb } from '#lib/server/db/index.js';
import {
	getOverdueWeek,
	getTopicQueue,
	getWeekOf
} from '#lib/server/family-worship/family-worship.js';
import { logger } from '#lib/server/logger.js';
import { isMealEstimateEnabled } from '#lib/server/meal-estimate/index.js';
import { formatTodayLabel, getISODayOfWeek, getTodayString } from '#lib/utils/date.js';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = getUser(locals);

	const today = getTodayString();
	const ranges = buildDateRanges(today);
	// The dashboard's Log Food dialog posts to /fitness; it reads mealEstimateEnabled from page data.
	const mealLogging = {
		mealForm: await superValidate(zod4(logMealSchema)),
		mealEstimateEnabled: isMealEstimateEnabled()
	};
	// The Family Worship card's "We did it" dialog posts to /family-worship.
	const sessionForm = await superValidate(zod4(sessionSchema));

	try {
		const db = getDb();
		const [data, dashboardGoals] = await Promise.all([
			runDashboardQueries(db, user.id, ranges),
			getDashboardGoalsForUser(user.id, db)
		]);

		const journalCountByDate = buildCountByDateMap(data.journalDateCounts);
		const workoutCountByDate = buildCountByDateMap(data.workoutDateCounts);
		const meditationCountByDate = buildMeditationCountByDate(
			data.meditationSessionsInRange,
			ranges.startOfLastWeekDate,
			ranges.endOfThisWeekDate
		);
		const { counts: visitHealthCounts, names: visitHealthNames } = buildVisitHealth(
			data.groupStatuses
		);

		return {
			todayLabel: formatTodayLabel(),
			today,
			todayDowIndex: getISODayOfWeek(today),
			stats: {
				journalThisWeek: sumCountsByDate(journalCountByDate, ranges.thisWeekDates),
				journalLastWeek: sumCountsByDate(journalCountByDate, ranges.lastWeekDates),
				meditationThisWeek: sumCountsByDate(meditationCountByDate, ranges.thisWeekDates),
				meditationLastWeek: sumCountsByDate(meditationCountByDate, ranges.lastWeekDates),
				workoutsThisWeek: sumCountsByDate(workoutCountByDate, ranges.thisWeekDates),
				workoutsLastWeek: sumCountsByDate(workoutCountByDate, ranges.lastWeekDates),
				workoutsCompletedMonth: Number(data.workoutCountMonth[0]?.count || 0)
			},
			taskStats: buildTaskStats(
				data.tasksCompletionRaw,
				data.openHighPriorityResult,
				data.openTotalResult,
				data.openHighPriorityTitlesRaw,
				data.openTotalTitlesRaw,
				ranges.thisWeekDates,
				ranges.lastWeekDates
			),
			// The query filters on dueDate, so it is never null here.
			dueSoonTasks: data.dueSoonTasksRaw.flatMap((t) =>
				t.dueDate ? [{ id: t.id, title: t.title, dueDate: t.dueDate }] : []
			),
			agendaCompletionTrend: buildAgendaCompletionTrend(
				data.agendaEntriesForTrend,
				ranges.startOfThisWeekDate
			),
			workoutTypeBreakdown: data.workoutTypeBreakdownRaw
				.map((r) => ({ type: r.type, count: Number(r.count || 0) }))
				.sort((a, b) => b.count - a.count),
			visitHealthCounts,
			visitHealthNames,
			upcomingVisits: buildUpcomingVisits(
				data.upcomingVisitsByDateRaw,
				data.upcomingNextVisitsRaw.filter(
					(v): v is UpcomingNextVisitRow => v.scheduledVisitDate !== null
				),
				today
			),
			recentActivity: buildActivityFeed(data),
			keepUpItems: buildKeepUpItems(data.agendaEntriesForTrend, data.activeStandingItemIds, today),
			daysSinceLastWorkout: buildDaysSinceLastWorkout(data.recentWorkoutRaw, today),
			todayAgendaSummary: buildTodayAgendaSummary(data.agendaEntriesForTrend, today),
			todayMeals: buildTodayMeals(data.todayMealsRaw, data.calorieTargetRaw),
			dashboardGoals,
			familyWorship: buildFamilyWorshipCard(
				getWeekOf(db, user.id, today),
				today,
				getOverdueWeek(db, user.id, today)
			),
			familyWorshipTopics: getTopicQueue(db, user.id).map(({ id, title }) => ({ id, title })),
			sessionForm,
			...mealLogging
		};
	} catch (error) {
		logger.error('Failed to load dashboard data', error);
		return {
			...emptyDashboardReturn(),
			familyWorshipTopics: [],
			sessionForm,
			...mealLogging,
			loadError: 'Failed to load dashboard data. Please try refreshing the page.'
		};
	}
};
