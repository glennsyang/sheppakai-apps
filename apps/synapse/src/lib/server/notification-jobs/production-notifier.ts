import type { PushSender } from '@sheppakai/shared/web-push';

import { mailer } from '../email/index';
import { pushSender } from '../push/index';
import type { EmailMessage, Notifier } from './notifier';

type NotifierDeps = {
	mailer: { send(message: EmailMessage): Promise<void> };
	pushSender: Pick<PushSender, 'sendToUser'>;
};

/** Email through Brevo; push to the recipient's own devices through the Push Sender. */
export function createProductionNotifier(deps: NotifierDeps): Notifier {
	return {
		email: (message) => deps.mailer.send(message),
		async push(recipient, { title, body, url }) {
			const { delivered } = await deps.pushSender.sendToUser(recipient.id, {
				title,
				body,
				url,
				urgency: 'high'
			});
			return delivered > 0;
		}
	};
}

export const productionNotifier = createProductionNotifier({ mailer, pushSender });
