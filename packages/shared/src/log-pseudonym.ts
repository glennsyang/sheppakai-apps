import { createHmac } from 'node:crypto';

/**
 * The logger strips `email` in production; this still correlates repeated attempts against one
 * account.
 */
export function pseudonymize(value: string, secret: string): string {
	return createHmac('sha256', secret).update(value.trim().toLowerCase()).digest('hex').slice(0, 16);
}
