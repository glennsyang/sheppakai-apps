const ORIGIN = 'https://budget.example.com';

type FieldValue = string | File;

type ActionEventOptions = {
	user?: Partial<NonNullable<App.Locals['user']>> | null;
	locals?: Partial<App.Locals>;
	getClientAddress?: () => string;
	cookies?: { get: (name: string) => string | undefined; set: (...args: unknown[]) => void };
};

export type ActionEvent = {
	request: Request;
	url: URL;
	locals: Partial<App.Locals>;
	getClientAddress: () => string;
	cookies: NonNullable<ActionEventOptions['cookies']>;
};

type ActionForm<T> = {
	data: T;
	valid: boolean;
	errors: Record<string, string[] | undefined>;
	message?: App.Superforms.Message;
};

type ActionOutcome<T = unknown> = {
	status?: number;
	data?: { form: ActionForm<T> };
	form?: ActionForm<T>;
};

export function actionEvent(
	path: string,
	action: string,
	fields: Record<string, FieldValue | null | undefined> = {},
	options: ActionEventOptions = {}
): ActionEvent {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) {
		if (value != null) body.set(key, value);
	}
	const url = new URL(`${path}?/${action}`, ORIGIN);
	return {
		request: new Request(url, { method: 'POST', body }),
		url,
		locals: options.locals ?? { user: (options.user ?? null) as App.Locals['user'] },
		getClientAddress: options.getClientAddress ?? (() => '127.0.0.1'),
		cookies: options.cookies ?? { get: () => undefined, set: () => undefined }
	};
}

export async function runAction<T = unknown>(
	action: (event: never) => unknown,
	event: ActionEvent
): Promise<ActionOutcome<T>> {
	const call = action as (event: ActionEvent) => unknown;
	return (await call(event)) as ActionOutcome<T>;
}
