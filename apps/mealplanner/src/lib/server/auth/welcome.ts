import { BETTER_AUTH_BASE_URL } from '$app/env/private';
import { createWelcomeSender } from '@sheppakai/shared/welcome';

import { sendWelcomeEmail } from '../email';
import { auth } from './index';

export const sendWelcome = createWelcomeSender({
	auth,
	baseUrl: BETTER_AUTH_BASE_URL,
	sendWelcomeEmail
});
