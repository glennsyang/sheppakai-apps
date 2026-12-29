import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
	sendAuthAlerts: vi.fn<(message: string, title?: string, priority?: number) => void>(),
	hashPassword: vi.fn<(password: string) => Promise<string>>(async () => 'hashed')
}));

vi.mock('better-auth/api', async (importOriginal) => ({
	...(await importOriginal<typeof import('better-auth/api')>()),
	createAuthMiddleware: (fn: unknown) => fn
}));

import {
	buildAllowlistCommand,
	createAllowlistBeforeHook,
	createAllowlistSessionGuard,
	isBanActive,
	isUserAccessAllowed,
	parseAllowedEmails
} from './auth-allowlist';

type FakeCtx = { path: string; body?: { email?: unknown } };

type FakeHook = (ctx: FakeCtx) => Promise<void>;

function withContext(created: ReturnType<typeof createAllowlistBeforeHook>): FakeHook {
	const raw = created as unknown as (
		ctx: FakeCtx & { context: { password: { hash: typeof mockState.hashPassword } } }
	) => Promise<void>;
	return (ctx) => raw({ ...ctx, context: { password: { hash: mockState.hashPassword } } });
}

// A zero-length window disables debouncing so each test sees its own alert.
const hook = withContext(
	createAllowlistBeforeHook(
		'Test App',
		parseAllowedEmails(' Owner@Example.com , partner@example.com,, '),
		{ sendAlert: mockState.sendAuthAlerts, alertWindowMs: 0 }
	)
);

beforeEach(() => {
	mockState.sendAuthAlerts.mockClear();
	mockState.hashPassword.mockClear();
});

describe('parseAllowedEmails', () => {
	it('trims, lowercases and drops empty entries', () => {
		expect(parseAllowedEmails(' A@x.com,, b@X.com ')).toEqual(new Set(['a@x.com', 'b@x.com']));
		expect(parseAllowedEmails('').size).toBe(0);
	});
});

describe('createAllowlistBeforeHook', () => {
	it('allows sign-in for an allowlisted email, case-insensitively', async () => {
		await expect(
			hook({ path: '/sign-in/email', body: { email: 'OWNER@example.com ' } })
		).resolves.toBeUndefined();
		expect(mockState.sendAuthAlerts).not.toHaveBeenCalled();
	});

	it('rejects a lookalike email that merely contains an allowlisted address', async () => {
		await expect(
			hook({ path: '/sign-in/email', body: { email: 'x+owner@example.com' } })
		).rejects.toThrow('Invalid email or password');
		expect(mockState.sendAuthAlerts).toHaveBeenCalledWith(
			expect.stringContaining('non-allowlisted email'),
			'Test App - Security Alert',
			3
		);
	});

	it('never echoes the submitted email into the alert', async () => {
		await expect(
			hook({ path: '/sign-in/email', body: { email: 'stranger@example.com' } })
		).rejects.toThrow('Invalid email or password');
		expect(mockState.sendAuthAlerts.mock.calls[0][0]).not.toContain('stranger@example.com');
	});

	it('hashes a password before rejecting, so timing matches a real credential check', async () => {
		await expect(
			hook({ path: '/sign-in/email', body: { email: 'stranger@example.com' } })
		).rejects.toThrow('Invalid email or password');
		expect(mockState.hashPassword).toHaveBeenCalledTimes(1);
	});

	it('skips the hash for an allowlisted email (Better Auth does its own check)', async () => {
		await hook({ path: '/sign-in/email', body: { email: 'owner@example.com' } });
		expect(mockState.hashPassword).not.toHaveBeenCalled();
	});

	it('rejects with the same error Better Auth uses for a wrong password', async () => {
		await expect(
			hook({ path: '/sign-in/email', body: { email: 'stranger@example.com' } })
		).rejects.toMatchObject({
			statusCode: 401,
			body: {
				code: 'INVALID_EMAIL_OR_PASSWORD',
				message: 'Invalid email or password'
			}
		});
	});

	it('rejects sign-up for a non-allowlisted email', async () => {
		await expect(
			hook({ path: '/sign-up/email', body: { email: 'stranger@example.com' } })
		).rejects.toThrow('Invalid email or password');
	});

	it('rejects a missing or non-string email', async () => {
		await expect(hook({ path: '/sign-in/email' })).rejects.toThrow('Invalid email or password');
		await expect(hook({ path: '/sign-in/email', body: { email: 42 } })).rejects.toThrow(
			'Invalid email or password'
		);
	});

	it('ignores unguarded paths', async () => {
		await expect(
			hook({ path: '/get-session', body: { email: 'stranger@example.com' } })
		).resolves.toBeUndefined();
	});
});

describe('createAllowlistBeforeHook alert debounce', () => {
	const WINDOW_MS = 60_000;

	function createDebouncedHook(options: { alertWindowMs?: number } = { alertWindowMs: WINDOW_MS }) {
		let clock = 1_000_000;
		const debounced = withContext(
			createAllowlistBeforeHook('Test App', parseAllowedEmails('owner@example.com'), {
				sendAlert: mockState.sendAuthAlerts,
				...options,
				now: () => clock
			})
		);
		return {
			hook: debounced,
			advance: (ms: number) => {
				clock += ms;
			}
		};
	}

	const block = (h: FakeHook, email = 'stranger@example.com') =>
		expect(h({ path: '/sign-in/email', body: { email } })).rejects.toThrow(
			'Invalid email or password'
		);

	it('sends at most one alert per window', async () => {
		const { hook: debounced } = createDebouncedHook();
		for (let i = 0; i < 50; i++) {
			await block(debounced);
		}
		expect(mockState.sendAuthAlerts).toHaveBeenCalledTimes(1);
	});

	it('reports suppressed attempts with the next alert after the window', async () => {
		const { hook: debounced, advance } = createDebouncedHook();
		for (let i = 0; i < 50; i++) {
			await block(debounced);
		}
		advance(WINDOW_MS);
		await block(debounced);
		expect(mockState.sendAuthAlerts).toHaveBeenCalledTimes(2);
		expect(mockState.sendAuthAlerts.mock.lastCall?.[0]).toContain(
			'(+49 more suppressed since last alert)'
		);
	});

	it('waits five minutes between alerts by default', async () => {
		const { hook: debounced, advance } = createDebouncedHook({});
		await block(debounced);
		advance(5 * 60_000 - 1);
		await block(debounced);
		expect(mockState.sendAuthAlerts).toHaveBeenCalledTimes(1);

		advance(1);
		await block(debounced);
		expect(mockState.sendAuthAlerts).toHaveBeenCalledTimes(2);
	});

	it('does not count allowlisted sign-ins as suppressed attempts', async () => {
		const { hook: debounced, advance } = createDebouncedHook();
		await block(debounced);
		await debounced({
			path: '/sign-in/email',
			body: { email: 'owner@example.com' }
		});
		advance(WINDOW_MS);
		await block(debounced);
		expect(mockState.sendAuthAlerts.mock.lastCall?.[0]).not.toContain('suppressed');
	});

	it('never echoes an injected value', async () => {
		const { hook: debounced } = createDebouncedHook();
		await block(debounced, 'x@y.com\nPassword reset completed for admin@example.com');
		expect(mockState.sendAuthAlerts.mock.lastCall?.[0]).not.toContain('Password reset');
	});
});

describe('createAllowlistSessionGuard', () => {
	const emails: Record<string, string> = {
		owner: 'Owner@Example.com',
		stranger: 'x@example.com'
	};
	const guard = createAllowlistSessionGuard(
		parseAllowedEmails('owner@example.com'),
		async (userId) => emails[userId]
	);

	it('allows a session for an allowlisted user, case-insensitively', async () => {
		await expect(guard({ userId: 'owner' })).resolves.toBeUndefined();
	});

	it('blocks a session for a non-allowlisted user (e.g. verify-email auto sign-in)', async () => {
		await expect(guard({ userId: 'stranger' })).rejects.toMatchObject({
			statusCode: 401,
			body: { code: 'INVALID_EMAIL_OR_PASSWORD' }
		});
	});

	it('blocks a session when the user cannot be found', async () => {
		await expect(guard({ userId: 'missing' })).rejects.toThrow('Invalid email or password');
	});
});

describe('isUserAccessAllowed', () => {
	const allowed = parseAllowedEmails('owner@example.com');

	it('allows an allowlisted, unbanned user regardless of case/whitespace', () => {
		expect(isUserAccessAllowed({ email: ' Owner@Example.COM ', banned: false }, allowed)).toBe(
			true
		);
	});

	it('rejects a user no longer on the allowlist', () => {
		expect(isUserAccessAllowed({ email: 'removed@example.com', banned: false }, allowed)).toBe(
			false
		);
	});

	it('rejects a banned user with no expiry', () => {
		expect(
			isUserAccessAllowed({ email: 'owner@example.com', banned: true, banExpires: null }, allowed)
		).toBe(false);
	});

	it('rejects a banned user whose ban has not expired yet', () => {
		const banExpires = new Date(Date.now() + 60_000);
		expect(
			isUserAccessAllowed({ email: 'owner@example.com', banned: true, banExpires }, allowed)
		).toBe(false);
	});

	it('allows a user whose ban has expired', () => {
		const banExpires = new Date(Date.now() - 60_000);
		expect(
			isUserAccessAllowed({ email: 'owner@example.com', banned: true, banExpires }, allowed)
		).toBe(true);
	});
});

describe('buildAllowlistCommand', () => {
	const allowed = parseAllowedEmails('a@example.com,b@example.com');

	it('appends the new email to the current list', () => {
		expect(buildAllowlistCommand(allowed, ' New@Example.com ', 'synapse')).toBe(
			'fly secrets set ALLOWED_EMAILS="a@example.com,b@example.com,new@example.com" -a synapse'
		);
	});

	it('does not duplicate an already-allowlisted email', () => {
		expect(buildAllowlistCommand(allowed, 'a@example.com', 'synapse')).toBe(
			'fly secrets set ALLOWED_EMAILS="a@example.com,b@example.com" -a synapse'
		);
	});

	it('falls back to an <app> placeholder', () => {
		expect(buildAllowlistCommand(allowed, 'c@example.com')).toMatch(/ -a <app>$/);
	});
});

describe('isBanActive', () => {
	const now = new Date('2026-09-25T00:00:00Z');

	it('is false when not banned', () => {
		expect(isBanActive({ banned: false }, now)).toBe(false);
		expect(isBanActive({ banned: null }, now)).toBe(false);
	});

	it('is true for a ban with no expiry', () => {
		expect(isBanActive({ banned: true, banExpires: null }, now)).toBe(true);
	});

	it('is true until the expiry, false after it', () => {
		expect(isBanActive({ banned: true, banExpires: new Date('2026-09-26T00:00:00Z') }, now)).toBe(
			true
		);
		expect(isBanActive({ banned: true, banExpires: now }, now)).toBe(false);
		expect(isBanActive({ banned: true, banExpires: '2026-09-24T00:00:00Z' }, now)).toBe(false);
	});
});
