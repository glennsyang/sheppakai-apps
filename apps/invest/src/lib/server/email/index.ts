import { BREVO_API_KEY, BREVO_FROM_ADDRESS } from '$app/env/private';
import {
	createAuthEmails,
	createMailer,
	emailButtonStyle,
	escapeHtml,
	renderEmailLayout,
	type EmailTheme
} from '@sheppakai/shared/email';
import type { WelcomeEmailPayload } from '@sheppakai/shared/welcome';

import type { AlertEmail } from '../alerts';
import { logger } from '../logger';

const mailer = createMailer({
	apiKey: BREVO_API_KEY,
	from: BREVO_FROM_ADDRESS,
	appName: 'Sheppakai Invest',
	logger
});

const FOOTER = 'Sheppakai Invest - Your Personal Investment Tracker';

/** Colours of the app icon (orange). Every email this app sends uses them, except the ones with their own accent. */
const EMAIL_THEME: EmailTheme = {
	headerAccent: '#ea580c 0%, #c2410c 100%',
	buttonAccent: '#c2410c 0%, #9a3412 100%',
	linkColor: '#c2410c'
};

export const {
	sendVerificationEmail,
	sendPasswordResetEmail,
	sendPasswordChangedEmail,
	sendPasskeyAddedEmail,
	sendNewUserEmail
} = createAuthEmails({ mailer, theme: EMAIL_THEME, appName: 'Sheppakai Invest', footer: FOOTER });

function layout(title: string, heading: string, body: string): string {
	return renderEmailLayout({
		title,
		heading,
		body,
		accent: EMAIL_THEME.headerAccent,
		footer: FOOTER
	});
}

/**
 * The Daily update's one combined email of the price Alerts it fired, one line each. Throws on
 * failure; the alert step logs it and the Alerts stay fired.
 */
export async function sendAlertEmail(message: AlertEmail) {
	const items = message.lines
		.map((line) => `<li style="margin-bottom: 8px;">${escapeHtml(line)}</li>`)
		.join('');
	await mailer.send({
		to: message.to,
		name: message.name,
		subject: message.subject,
		label: 'price alert email',
		html: layout(
			message.subject,
			'Price alerts fired',
			`
		<p style="font-size: 16px; margin-bottom: 20px;">Hi ${escapeHtml(message.name)},</p>
		<p style="font-size: 16px; margin-bottom: 12px;">Last night's daily update fired these alerts:</p>
		<ul style="font-size: 15px; margin: 0 0 20px; padding-left: 20px;">${items}</ul>
		<p style="font-size: 14px; color: #6b7280;">
			Each one is now fired and won't be checked again until you re-arm it on the Alerts page.
		</p>`
		)
	});
}

/**
 * Sent when an admin creates an account. Unlike the other auth emails this one throws on
 * failure: the admin action awaits it and tells the admin to resend, since the new user has
 * no other way to learn the account exists.
 */
export async function sendWelcomeEmail(payload: WelcomeEmailPayload) {
	const setPasswordUrl = escapeHtml(payload.setPasswordUrl);
	const signInUrl = escapeHtml(payload.signInUrl);

	await mailer.send({
		to: payload.to,
		name: payload.name,
		subject: '[Sheppakai Invest] Your account is ready',
		label: 'welcome email',
		html: layout(
			'Welcome to Sheppakai Invest',
			'Welcome to Sheppakai Invest',
			`
		<p style="font-size: 16px; margin-bottom: 20px;">Hi ${escapeHtml(payload.name)},</p>
		<p style="font-size: 16px; margin-bottom: 20px;">
			An account has been created for you on Sheppakai Invest. To get started, choose your own password (at least 12 characters):
		</p>
		<div style="text-align: center; margin: 30px 0;">
			<a href="${setPasswordUrl}" style="${emailButtonStyle(EMAIL_THEME.buttonAccent)}">Set Your Password</a>
		</div>
		<p style="font-size: 14px; margin-bottom: 8px;"><strong>Then sign in:</strong></p>
		<ol style="font-size: 14px; margin: 0 0 20px; padding-left: 20px;">
			<li>Go to <a href="${signInUrl}" style="color: ${EMAIL_THEME.linkColor};">${signInUrl}</a> and sign in with your email and new password.</li>
			<li>On your first sign-in you'll get a verification email. Click the link in it to finish signing in.</li>
			<li>You can change your password any time from your Profile page.</li>
		</ol>
		<p style="font-size: 14px; color: #6b7280; margin-top: 20px;">
			The set-password link expires in 24 hours. If it has expired, go to the sign-in page and choose <strong>Forgot password</strong> to get a new one. No password has been shared with anyone: you are the only one who will know it.
		</p>`
		)
	});
}
