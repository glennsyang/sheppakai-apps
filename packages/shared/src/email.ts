import { BrevoClient } from '@getbrevo/brevo';

const HTML_ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

export function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

export interface EmailTheme {
	headerAccent: string;
	/** Must be dark enough for white 16px bold text (4.5:1). */
	buttonAccent: string;
	linkColor: string;
}

const DEFAULT_THEME: EmailTheme = {
	headerAccent: '#667eea 0%, #764ba2 100%',
	buttonAccent: '#667eea 0%, #764ba2 100%',
	linkColor: '#667eea'
};

export interface EmailLayoutOptions {
	title: string;
	heading: string;
	subheading?: string;
	/** Trusted HTML: callers escape any interpolated values. */
	body: string;
	footer: string;
	accent?: string;
	headingColor?: string;
	maxWidth?: string;
}

export function renderEmailLayout({
	title,
	heading,
	subheading,
	body,
	footer,
	accent = DEFAULT_THEME.headerAccent,
	headingColor = 'white',
	maxWidth = '600px'
}: EmailLayoutOptions): string {
	const subheadingHtml = subheading
		? `\n\t\t<p style="color: #e5e7eb; margin: 8px 0 0; font-size: 14px;">${escapeHtml(subheading)}</p>`
		: '';

	return `
<!DOCTYPE html>
<html>
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>${escapeHtml(title)}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: ${maxWidth}; margin: 0 auto; padding: 20px;">
	<div style="background: linear-gradient(135deg, ${accent}); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
		<h1 style="color: ${headingColor}; margin: 0; font-size: 28px;">${escapeHtml(heading)}</h1>${subheadingHtml}
	</div>
	<div style="background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px;">
		${body}
	</div>
	<div style="text-align: center; margin-top: 20px; padding: 20px; color: #9ca3af; font-size: 12px;">
		<p>${escapeHtml(footer)}</p>
	</div>
</body>
</html>
`;
}

export interface MailerLogger {
	info(message: string, meta?: Record<string, unknown>): void;
	error(message: string, error?: unknown, meta?: Record<string, unknown>): void;
}

export interface MailerOptions {
	apiKey: string;
	from: string;
	appName: string;
	logger: MailerLogger;
}

export interface SendEmailOptions {
	to: string;
	name?: string;
	subject: string;
	html: string;
	label: string;
}

/**
 * Info-level on purpose: production suppresses debug, and these lines tell an untriggered flow from
 * a provider failure. Rethrows, so the caller decides whether it matters.
 */
export function createMailer({ apiKey, from, appName, logger }: MailerOptions) {
	const brevo = new BrevoClient({ apiKey });

	return {
		async send({ to, name, subject, html, label }: SendEmailOptions): Promise<void> {
			logger.info(`Sending ${label}`, { to });

			let result;
			try {
				result = await brevo.transactionalEmails.sendTransacEmail({
					sender: { name: appName, email: from },
					to: [{ email: to, name }],
					subject,
					htmlContent: html
				});
			} catch (cause) {
				logger.error(`Failed to send ${label}`, cause, { to });
				throw cause instanceof Error ? cause : new Error('Brevo request failed', { cause });
			}

			logger.info(`${label[0].toUpperCase()}${label.slice(1)} sent`, {
				to,
				brevoMessageId: result.messageId
			});
		}
	};
}

export type Mailer = ReturnType<typeof createMailer>;

export function emailButtonStyle(accent: string): string {
	return `background: linear-gradient(135deg, ${accent}); color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600; display: inline-block; font-size: 16px;`;
}

export interface PasswordChangedEmailPayload {
	to: string;
	name: string;
	changedAt: Date;
	ipAddress?: string;
	userAgent?: string;
	source?: string;
	passkeysRemoved?: boolean;
}

export interface PasskeyAddedEmailPayload {
	to: string;
	name: string;
	deviceName: string | null;
	addedAt: Date;
	profileUrl: string;
}

export interface AuthEmailsOptions {
	mailer: Mailer;
	appName: string;
	/** For the times in security emails: the server's own zone is UTC. */
	timeZone: string;
	footer?: string;
	theme?: EmailTheme;
}

/** Each send rethrows a Brevo failure. The expiry lines must match `./auth-config`. */
export function createAuthEmails({
	mailer,
	appName,
	timeZone,
	footer = appName,
	theme = DEFAULT_THEME
}: AuthEmailsOptions) {
	const app = escapeHtml(appName);
	const subject = (text: string) => `[${appName}] ${text}`;
	const layout = (title: string, heading: string, body: string) =>
		renderEmailLayout({ title, heading, body, footer, accent: theme.headerAccent });
	const buttonStyle = emailButtonStyle(theme.buttonAccent);
	const formatMoment = (moment: Date) =>
		moment.toLocaleString('en-US', {
			timeZone,
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			timeZoneName: 'short'
		});

	async function sendVerificationEmail(to: string, name: string, verificationUrl: string) {
		await mailer.send({
			to,
			name,
			subject: subject('Verify your email address'),
			label: 'verification email',
			html: layout(
				'Verify your email',
				`Welcome to ${appName}`,
				`
		<p style="font-size: 16px; margin-bottom: 20px;">Hi ${escapeHtml(name)},</p>
		<p style="font-size: 16px; margin-bottom: 20px;">
			Please verify your email address to get started with ${app}.
		</p>
		<div style="text-align: center; margin: 30px 0;">
			<a href="${escapeHtml(verificationUrl)}" style="${buttonStyle}">Verify Email Address</a>
		</div>
		<p style="font-size: 14px; color: #6b7280; margin-top: 30px;">
			If you weren't expecting this, you can safely ignore this email.
		</p>
		<p style="font-size: 14px; color: #6b7280; margin-top: 10px;">
			This link will expire in 1 hour.
		</p>`
			)
		});
	}

	async function sendPasswordResetEmail(to: string, name: string, resetUrl: string) {
		await mailer.send({
			to,
			name,
			subject: subject('Reset your password'),
			label: 'password reset email',
			html: layout(
				'Reset your password',
				'Password Reset',
				`
		<p style="font-size: 16px; margin-bottom: 20px;">Hi ${escapeHtml(name)},</p>
		<p style="font-size: 16px; margin-bottom: 20px;">
			We received a request to reset your ${app} password. Click the button below to choose a new one.
		</p>
		<div style="text-align: center; margin: 30px 0;">
			<a href="${escapeHtml(resetUrl)}" style="${buttonStyle}">Reset Password</a>
		</div>
		<p style="font-size: 14px; color: #6b7280; margin-top: 30px;">
			If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged.
		</p>
		<p style="font-size: 14px; color: #6b7280; margin-top: 10px;">
			This link will expire in 10 minutes for security reasons.
		</p>`
			)
		});
	}

	async function sendPasswordChangedEmail(payload: PasswordChangedEmailPayload) {
		const changedAtText = escapeHtml(formatMoment(payload.changedAt));
		const ipAddress = escapeHtml(payload.ipAddress || 'Unavailable');
		const userAgent = escapeHtml(payload.userAgent || 'Unavailable');
		const source = escapeHtml(payload.source || 'Account settings');

		await mailer.send({
			to: payload.to,
			name: payload.name,
			subject: subject('Your password was changed'),
			label: 'password changed email',
			html: layout(
				'Password changed',
				'Password Updated',
				`
		<p style="font-size: 16px; margin-bottom: 20px;">Hi ${escapeHtml(payload.name)},</p>
		<p style="font-size: 16px; margin-bottom: 20px;">
			Your ${app} password was successfully changed.
		</p>
		<p style="font-size: 14px; margin-bottom: 8px;"><strong>When:</strong> ${changedAtText}</p>
		<p style="font-size: 14px; margin-bottom: 8px;"><strong>Source:</strong> ${source}</p>
		<p style="font-size: 14px; margin-bottom: 8px;"><strong>IP:</strong> ${ipAddress}</p>
		<p style="font-size: 14px; margin-bottom: 20px;"><strong>Device:</strong> ${userAgent}</p>${
			payload.passkeysRemoved
				? `
		<p style="font-size: 14px; margin-bottom: 20px;">
			For your security, every passkey on your account was removed. Sign in with your new password, then add a passkey again from your Profile page.
		</p>`
				: ''
		}
		<p style="font-size: 14px; color: #6b7280; margin-top: 20px;">
			If this wasn't you, reset your password immediately and contact support.
		</p>`
			)
		});
	}

	async function sendPasskeyAddedEmail(payload: PasskeyAddedEmailPayload) {
		const addedAtText = escapeHtml(formatMoment(payload.addedAt));
		const deviceName = escapeHtml(payload.deviceName || 'Unnamed passkey');

		await mailer.send({
			to: payload.to,
			name: payload.name,
			subject: subject('A passkey was added to your account'),
			label: 'passkey added email',
			html: layout(
				'Passkey added',
				'Passkey Added',
				`
		<p style="font-size: 16px; margin-bottom: 20px;">Hi ${escapeHtml(payload.name)},</p>
		<p style="font-size: 16px; margin-bottom: 20px;">
			A passkey was added to your ${app} account. It can now be used to sign in instead of your password.
		</p>
		<p style="font-size: 14px; margin-bottom: 8px;"><strong>Passkey:</strong> ${deviceName}</p>
		<p style="font-size: 14px; margin-bottom: 20px;"><strong>When:</strong> ${addedAtText}</p>
		<div style="text-align: center; margin: 30px 0;">
			<a href="${escapeHtml(payload.profileUrl)}" style="${buttonStyle}">View your passkeys</a>
		</div>
		<p style="font-size: 14px; color: #6b7280; margin-top: 20px;">
			Didn't do this? Reset your password now (choose <strong>Forgot password</strong> on the sign-in page). A reset signs out every device and removes every passkey, including this one.
		</p>`
			)
		});
	}

	async function sendNewUserEmail(to: string, name: string) {
		await mailer.send({
			to,
			name,
			subject: subject(`Welcome to ${appName}!`),
			label: 'new user email',
			html: layout(
				`Welcome to ${appName}`,
				`Welcome to ${appName}`,
				`
		<p style="font-size: 16px; margin-bottom: 20px;">Hi ${escapeHtml(name || to)},</p>
		<p style="font-size: 16px; margin-bottom: 20px;">
			We're excited to have you on board.
		</p>`
			)
		});
	}

	return {
		sendVerificationEmail,
		sendPasswordResetEmail,
		sendPasswordChangedEmail,
		sendPasskeyAddedEmail,
		sendNewUserEmail
	};
}
