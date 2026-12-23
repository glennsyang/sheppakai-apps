declare global {
	namespace App {
		interface Locals {
			user: import('#lib/server/auth/index.js').SessionUser | null;
			session: import('#lib/server/auth/index.js').SessionData | null;
			requestId?: string;
		}

		// Without this, superforms types `message` as `any`.
		namespace Superforms {
			type Message = { type: 'error' | 'success' | 'warning'; text: string };
		}
	}
}

export {};
