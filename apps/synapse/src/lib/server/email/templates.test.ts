import { describe, expect, it } from 'vitest';

import {
	buildMeditationReminderEmail,
	buildPlanningReminderEmail,
	buildWorkoutReminderEmail
} from './templates';

const NAVY_HEADER = 'linear-gradient(135deg, #273e6f 0%, #16274b 100%)';

describe('reminder email colours', () => {
	it('keeps the reminders’ own header accents instead of the Synapse navy', () => {
		const workout = buildWorkoutReminderEmail('Sam', 'Run', '7:00 AM').html;
		const meditation = buildMeditationReminderEmail('Sam', 'Breathing', '7:00 AM').html;

		expect(workout).toContain('linear-gradient(135deg, #f093fb 0%, #f5576c 100%)');
		expect(workout).not.toContain(NAVY_HEADER);
		expect(meditation).toContain('linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)');
		expect(meditation).not.toContain(NAVY_HEADER);
	});

	it('keeps the Family Worship header and gives its button the Synapse navy', () => {
		const html = buildPlanningReminderEmail('Sam', null, 'https://synapse.example.com/fw').html;

		expect(html).toContain(
			'<div style="background: linear-gradient(135deg, #f6d365 0%, #fda085 100%);'
		);
		expect(html).toContain(`style="background: ${NAVY_HEADER}; color: white;`);
		expect(html).not.toContain('#667eea');
	});
});
