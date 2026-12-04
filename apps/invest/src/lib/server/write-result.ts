/** A guarded write's answer: done, or refused with a status and a reason for the user. */
export type WriteResult = { ok: true } | { ok: false; status: 404 | 409; text: string };

export const refuse = (status: 404 | 409, text: string): WriteResult => ({
	ok: false,
	status,
	text
});
