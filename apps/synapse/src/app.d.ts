declare global {
	namespace App {
		interface Locals {
			user: import('#lib/server/auth.js').SessionUser | null;
			session: import('#lib/server/auth.js').SessionData | null;
			requestId?: string;
		}

		// Without this, superforms types `message` as `any`.
		namespace Superforms {
			type Message = {
				type: 'error' | 'success';
				text: string;
				reason?: string;
				id?: string;
			};
		}
	}
}

export {};
