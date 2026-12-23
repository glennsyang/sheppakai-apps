export type EmailContent = { subject: string; html: string; label: string };

export type EmailMessage = EmailContent & { to: string; name: string };

export type PushMessage = {
	title: string;
	body: string;
	url: string;
};

type PushRecipient = { id: string };

export type Notifier = {
	email(message: EmailMessage): Promise<void>;
	push(recipient: PushRecipient, message: PushMessage): Promise<boolean>;
};
