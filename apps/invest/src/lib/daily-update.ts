// What the client may know about a Daily update run (the publication stamp in the app band).

/** `partial`: some series weren't updated; `failed`: none were, or the provider refused our key. */
export const DAILY_UPDATE_OUTCOMES = ['ok', 'partial', 'failed'] as const;
export type DailyUpdateOutcome = (typeof DAILY_UPDATE_OUTCOMES)[number];

export type DailyUpdateRun = {
	finishedAt: Date;
	outcome: DailyUpdateOutcome;
	failedSeries: number;
};

/** The app band's publication stamp: the last run and the newest close date it stored. */
export type Publication = DailyUpdateRun & { closesOf: string | null };
