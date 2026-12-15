import { z } from 'zod';

/** Wealthsimple exports are a few KB a year; this stays under the server's request size limit. */
const IMPORT_MAX_BYTES = 400_000;

/** Step one of a Brokerage import: the Wealthsimple activity export, read in memory only. */
export const importUploadSchema = z.object({
	file: z
		.instanceof(File, { message: 'Choose a Wealthsimple activity export (.csv)' })
		.refine((f) => f.size > 0, 'Choose a Wealthsimple activity export (.csv)')
		.refine((f) => f.size <= IMPORT_MAX_BYTES, 'That file is too large for an activity export')
});

/**
 * Step two: the export's text again (the server keeps nothing between steps) and the Account
 * chosen for each Wealthsimple account not linked yet (`''` until one is chosen).
 */
export const importConfirmSchema = z.object({
	csv: z.string().min(1, 'Upload the export again').max(IMPORT_MAX_BYTES),
	links: z
		.array(z.object({ externalAccountId: z.string().min(1).max(100), accountId: z.string() }))
		.max(50)
});
