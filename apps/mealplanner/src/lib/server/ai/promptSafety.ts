/**
 * Prompt-injection backstop: newlines could fake a turn, and angle brackets could close the
 * prompt's delimiter tags.
 */
export function sanitizePromptText(text: string, maxLength: number): string {
	const sanitized = text
		.replace(/\s+/g, ' ')
		.replace(/[\p{Cc}]/gu, '')
		.replace(/[<>]/g, '')
		.trim();

	if (!sanitized) {
		throw new Error('Prompt text is empty after sanitization');
	}
	if (sanitized.length > maxLength) {
		throw new Error(`Prompt text exceeds maximum length of ${maxLength}`);
	}

	return sanitized;
}
