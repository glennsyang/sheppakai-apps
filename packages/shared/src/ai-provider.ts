export type AiProvider = 'gemini' | 'claude';

/**
 * The provider answered 200 with no text (filtered, truncated or blocked). Callers can fall back to
 * another provider.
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
