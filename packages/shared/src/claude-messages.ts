// The Claude Messages API wire format, for the shared modules that ask Claude for JSON.
import { isRecord } from './guards';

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

const CLAUDE_ENDPOINT = 'https://api.anthropic.com/v1/messages';
const CLAUDE_API_VERSION = '2026-10-21';

export type ClaudeRequest = {
	apiKey: string | undefined;
	model: string;
	maxTokens: number;
	effort: 'low' | 'medium';
	system?: string;
	/** Standard JSON Schema; every object needs `additionalProperties: false`. */
	schema: object;
	tools?: object[];
	messages: { role: 'user' | 'assistant'; content: unknown[] }[];
	signal: AbortSignal;
};

export type ClaudeReply = { stopReason: unknown; content: unknown[] };

/** Sends one Messages request. Throws a plain `Error` for transport and provider failures. */
export async function sendToClaude({
	apiKey,
	model,
	maxTokens,
	effort,
	system,
	schema,
	tools,
	messages,
	signal
}: ClaudeRequest): Promise<ClaudeReply> {
	if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set');

	const response = await fetch(CLAUDE_ENDPOINT, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'x-api-key': apiKey,
			'anthropic-version': CLAUDE_API_VERSION
		},
		body: JSON.stringify({
			model,
			max_tokens: maxTokens,
			...(system ? { system } : {}),
			output_config: { effort, format: { type: 'json_schema', schema } },
			...(tools ? { tools } : {}),
			messages
		}),
		signal
	});

	if (!response.ok) throw new Error(`Claude request failed with status ${response.status}`);

	const body: unknown = await response.json();
	if (!isRecord(body)) throw new Error('Claude returned a non-object response');
	return {
		stopReason: body.stop_reason,
		content: Array.isArray(body.content) ? (body.content as unknown[]) : []
	};
}

/** The JSON a finished reply answers with, unvalidated. */
export function parseClaudeJson({ stopReason, content }: ClaudeReply): unknown {
	// A refusal or a max_tokens cut-off may not match the schema.
	if (stopReason !== 'end_turn') throw new Error(`Claude stopped with ${String(stopReason)}`);

	// Claude can write text around a tool call; only the last block is the answer.
	const answer = content
		.flatMap((block) =>
			isRecord(block) && block.type === 'text' && typeof block.text === 'string' ? [block.text] : []
		)
		.at(-1);
	if (!answer) throw new AiNoOutputError('claude', undefined);
	return JSON.parse(answer);
}
