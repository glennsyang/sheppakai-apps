// Success and failure must return this exact banner, so it can't reveal whether an account exists.
export const FORGOT_PASSWORD_RESPONSE = {
	type: 'success',
	text: 'If an account exists with that email, you will receive a password reset link.'
} as const;
