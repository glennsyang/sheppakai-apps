export interface NtfyOptions {
	title: string;
	priority?: number;
	tags?: string;
	click?: string;
	logger: {
		info(message: string, meta?: Record<string, unknown>): void;
		error(message: string, error?: unknown): void;
	};
}

/** Never throws. Skips the `.invalid` placeholder host: alert bodies are operator-only. */
export async function sendNtfy(
	url: string,
	message: string,
	{ title, priority = 3, tags = 'rotating_light', click, logger }: NtfyOptions
): Promise<boolean> {
	let target: URL;
	try {
		target = new URL(url);
	} catch {
		logger.error('Alerts URL is not a valid URL; skipping alert');
		return false;
	}
	if (target.hostname === 'invalid' || target.hostname.endsWith('.invalid')) {
		logger.info('Alerts disabled (alerts URL unset); skipping', { title });
		return false;
	}

	try {
		const response = await fetch(target.href, {
			method: 'POST',
			body: message,
			headers: {
				Title: title,
				Priority: priority.toString(),
				Tags: tags,
				...(click ? { Click: click } : {})
			}
		});

		return response.ok;
	} catch (err) {
		logger.error('Notification failed', err);
		return false;
	}
}
