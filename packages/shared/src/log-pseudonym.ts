import { createHmac } from 'node:crypto';

/**
 * A stable, non-reversible stand-in for an identifier (e.g. a submitted email) in
 * security-event logs. The logger strips `email` in production, so this lets repeated
 * attempts against one account be correlated without writing the address itself.
 */
export function pseudonymize(value: string, secret: string): string {
	return createHmac('sha256', secret).update(value.trim().toLowerCase()).digest('hex').slice(0, 16);
}
