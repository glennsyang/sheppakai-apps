export type AiProvider = 'gemini' | 'claude';

/**
 * The provider answered 200 but with no text to parse: Gemini filtered or truncated its own
 * answer (e.g. `finishReason: RECITATION`, `SAFETY`, `MAX_TOKENS`) or blocked the prompt
 * (`blockReason`), or Claude ended its turn without any. Callers can fall back to another
 * provider on this error.
 */
export class AiNoOutputError extends Error {
	constructor(
		readonly provider: AiProvider,
		readonly reason: string | undefined
	) {
		super(
			`${provider === 'gemini' ? 'Gemini' : 'Claude'} returned no text content (${reason ?? 'no reason given'})`
		);
		this.name = 'AiNoOutputError';
	}
}
