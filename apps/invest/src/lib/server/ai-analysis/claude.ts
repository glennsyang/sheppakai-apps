import { research } from '@sheppakai/shared/ai-research';
import { z } from 'zod';

import { CONFIDENCES, STANCES } from '#lib/ai-analysis.js';

import { SYSTEM_PROMPT, userPrompt } from './prompt';
import type { Analyst } from './types';

const MODEL = 'claude-sonnet-5-6';
const TIMEOUT_MS = 120_000;

const text = z.string().trim().min(1);

const answerSchema = z.object({
	stance: z.enum(STANCES),
	confidence: z.enum(CONFIDENCES),
	summary: text,
	reasonsFor: z.array(text),
	reasonsAgainst: z.array(text),
	targetPriceView: text,
	whatWouldChangeThis: z.array(text),
	// Shown as links, and a web page Claude read may have chosen them: never `javascript:`.
	sources: z.array(z.object({ title: text, url: z.url({ protocol: /^https?$/ }) }))
});

const string = { type: 'string' };
const strings = { type: 'array', items: string };

/** `answerSchema` for Claude, by hand: the API refuses some of what Zod would generate. */
const OUTPUT_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: Object.keys(answerSchema.shape),
	properties: {
		stance: { type: 'string', enum: STANCES },
		confidence: { type: 'string', enum: CONFIDENCES },
		summary: string,
		reasonsFor: strings,
		reasonsAgainst: strings,
		targetPriceView: string,
		whatWouldChangeThis: strings,
		sources: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'url'],
				properties: { title: string, url: string }
			}
		}
	} satisfies Record<keyof typeof answerSchema.shape, object>
};

/** The real analyst: Claude with web search. A run takes 30–90 seconds and costs money. */
export function createClaudeAnalyst(apiKey: string | undefined): Analyst {
	return {
		model: MODEL,
		async analyze(request) {
			const { json, sourceUrls } = await research({
				apiKey,
				model: MODEL,
				system: SYSTEM_PROMPT,
				prompt: userPrompt(request),
				schema: OUTPUT_SCHEMA,
				timeoutMs: TIMEOUT_MS
			});
			const answer = answerSchema.parse(json);
			return { ...answer, sources: answer.sources.filter((s) => sourceUrls.includes(s.url)) };
		}
	};
}
