export const DAILY_UPDATE_OUTCOMES = ['ok', 'partial', 'failed'] as const;
export type DailyUpdateOutcome = (typeof DAILY_UPDATE_OUTCOMES)[number];

export type DailyUpdateRun = {
	finishedAt: Date;
	outcome: DailyUpdateOutcome;
	failedSeries: number;
};

export type Publication = DailyUpdateRun & { closesOf: string | null };
