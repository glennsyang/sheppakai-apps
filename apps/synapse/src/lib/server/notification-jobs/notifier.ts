/**
 * The seam between notification jobs and the outside world. Production sends email through
 * Brevo and Push Notifications through the Push Sender (`production-notifier.ts`); tests pass a
 * fake that records.
 */

export type EmailContent = { subject: string; html: string; label: string };

export type EmailMessage = EmailContent & { to: string; name: string };

export type PushMessage = {
	title: string;
	body: string;
	/** App path (e.g. `/visits/abc`) opened when the push is tapped. */
	url: string;
};

/** Who a push goes to: every device where this user turned Push Notifications on. */
type PushRecipient = { id: string };

export type Notifier = {
	/** Throws when the email could not be sent. */
	email(message: EmailMessage): Promise<void>;
	/** Resolves false when the push reached no device (none subscribed, or every send failed). */
	push(recipient: PushRecipient, message: PushMessage): Promise<boolean>;
};
