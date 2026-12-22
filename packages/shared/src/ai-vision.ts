// Photo and/or text → structured JSON from Gemini or Claude. Apps own the prompt, the output
// schemas and the validation of what comes back; this module owns the uploaded image and the
// provider wire formats.
import { AiNoOutputError, type AiProvider } from './ai-provider';
import { parseClaudeJson, sendToClaude } from './claude-messages';
import { isRecord } from './guards';

export { AiNoOutputError, type AiProvider };

export const AI_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type AiImage = {
	base64: string;
	mimeType: (typeof AI_IMAGE_TYPES)[number];
};

export const MAX_AI_IMAGE_BYTES = 5 * 1024 * 1024;

const REQUEST_TIMEOUT_MS = 30_000;

/** The uploaded form value as a provider-ready image, or null if it isn't an allowed image. */
export async function toAiImage(value: FormDataEntryValue | null): Promise<AiImage | null> {
	if (!(value instanceof File) || value.size === 0 || value.size > MAX_AI_IMAGE_BYTES) return null;
	const mimeType = AI_IMAGE_TYPES.find((type) => type === value.type);
	if (!mimeType) return null;
	return { mimeType, base64: Buffer.from(await value.arrayBuffer()).toString('base64') };
}

export type ExtractJsonRequest = {
	provider: AiProvider;
	apiKey: string | undefined;
	model: string;
	prompt: string;
	/** System instructions, sent apart from the prompt. Left out when not set. */
	system?: string;
	/** Left out for text-only requests. */
	image?: AiImage | null;
	/**
	 * The output shape in each provider's dialect. Claude takes standard JSON Schema (every
	 * object needs `additionalProperties: false`); Gemini takes its OpenAPI-style schema
	 * (uppercase types, `nullable`).
	 */
	schemas: { claude: object; gemini: object };
};

/**
 * Sends the prompt (and image) to the provider and returns its parsed JSON, unvalidated: the
 * caller checks it against its own Zod schema. Throws a `SyntaxError` when the provider answers
 * with malformed JSON, an `AiNoOutputError` when it answers with no text, and a plain `Error` for
 * transport and provider failures.
 */
export async function extractJson(request: ExtractJsonRequest): Promise<unknown> {
	return request.provider === 'claude' ? extractWithClaude(request) : extractWithGemini(request);
}

async function extractWithClaude({
	apiKey,
	model,
	prompt,
	system,
	image,
	schemas
}: ExtractJsonRequest): Promise<unknown> {
	const content: object[] = [{ type: 'text', text: prompt }];
	if (image) {
		content.unshift({
			type: 'image',
			source: { type: 'base64', media_type: image.mimeType, data: image.base64 }
		});
	}

	const reply = await sendToClaude({
		apiKey,
		model,
		maxTokens: 4096,
		effort: 'low',
		system,
		schema: schemas.claude,
		messages: [{ role: 'user', content }],
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
	return parseClaudeJson(reply);
}

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Why Gemini sent no text: the prompt's blockReason or the first candidate's finishReason. */
function geminiNoTextReason(body: unknown): string | undefined {
	if (!isRecord(body)) return undefined;
	if (isRecord(body.promptFeedback) && typeof body.promptFeedback.blockReason === 'string') {
		return `blockReason: ${body.promptFeedback.blockReason}`;
	}
	const [candidate] = Array.isArray(body.candidates) ? (body.candidates as unknown[]) : [];
	if (isRecord(candidate) && typeof candidate.finishReason === 'string') {
		return `finishReason: ${candidate.finishReason}`;
	}
	return undefined;
}

/** The first non-thought text part of the first candidate. */
function geminiResponseText(body: unknown): string | undefined {
	if (!isRecord(body) || !Array.isArray(body.candidates)) return undefined;
	const [candidate] = body.candidates as unknown[];
	if (!isRecord(candidate) || !isRecord(candidate.content)) return undefined;
	const parts = candidate.content.parts;
	if (!Array.isArray(parts)) return undefined;
	for (const part of parts as unknown[]) {
		if (isRecord(part) && part.thought !== true && typeof part.text === 'string') {
			return part.text;
		}
	}
	return undefined;
}

async function extractWithGemini({
	apiKey,
	model,
	prompt,
	system,
	image,
	schemas
}: ExtractJsonRequest): Promise<unknown> {
	if (!apiKey) throw new Error('GEMINI_API_KEY is not set');

	const parts: object[] = [{ text: prompt }];
	if (image) parts.unshift({ inline_data: { mime_type: image.mimeType, data: image.base64 } });

	const response = await fetch(`${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
		body: JSON.stringify({
			...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
			contents: [{ parts }],
			generationConfig: {
				// 'low' measured ~2.5s vs ~12s at the default, with the same extraction.
				thinkingConfig: { thinkingLevel: 'low' },
				responseMimeType: 'application/json',
				responseSchema: schemas.gemini
			}
		}),
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});

	if (!response.ok) throw new Error(`Gemini request failed with status ${response.status}`);

	const body: unknown = await response.json();
	const text = geminiResponseText(body);
	if (!text) throw new AiNoOutputError('gemini', geminiNoTextReason(body));
	return JSON.parse(text);
}
