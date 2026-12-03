import { z } from 'zod';

import { CURRENCIES, MARKETS, SECURITY_TYPES } from '../securities';

const SECURITY_QUERY_MAX = 50;

export const searchSecuritiesSchema = z.object({
	query: z
		.string()
		.trim()
		.min(1, 'Type a ticker or a company name')
		.max(SECURITY_QUERY_MAX, `Keep it to ${SECURITY_QUERY_MAX} characters or fewer`)
});

/** A search result posted back by the picker. Market, currency and type are checked again here. */
export const pickSecuritySchema = z.object({
	// Upper-cased so `shop` and `SHOP` can't become two Securities (ADR 0002).
	ticker: z.string().trim().toUpperCase().min(1).max(20),
	market: z.enum(MARKETS),
	name: z.string().trim().min(1).max(200),
	type: z.enum(SECURITY_TYPES),
	currency: z.enum(CURRENCIES),
	isin: z
		.string()
		.trim()
		.max(12)
		.optional()
		.transform((value) => value || null)
});
