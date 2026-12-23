// Lets this package type-check on its own; apps use their own declarations.
declare global {
	namespace App {
		interface Locals {
			requestId?: string;
			user: { id: string; role?: string | null; email: string; name: string } | null;
			session: { token: string } | null;
		}

		namespace Superforms {
			type Message = { type: 'error' | 'success'; text: string };
		}
	}
}

declare module '$app/types' {
	interface AppTypes {
		RouteId(): '/';
		RouteParams(): Record<string, never>;
		LayoutParams(): { '/': Partial<Record<string, string>> };
	}
}

export {};
