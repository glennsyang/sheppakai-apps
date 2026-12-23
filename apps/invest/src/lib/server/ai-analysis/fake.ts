import type { Analyst, AnalystRequest } from './types';

export function createFakeAnalyst(): Analyst & { requests: AnalystRequest[] } {
	const requests: AnalystRequest[] = [];
	return {
		model: 'fake',
		requests,
		async analyze(request) {
			requests.push(request);
			return {
				stance: 'wait_for_target',
				confidence: 'medium',
				summary: `Canned AI analysis of ${request.ticker} from the fake provider. No model was asked and nothing here is real.`,
				reasonsFor: ['A canned reason for buying.', 'Another canned reason for buying.'],
				reasonsAgainst: ['A canned reason against buying.'],
				targetPriceView: 'A canned view on the target price.',
				whatWouldChangeThis: ['A canned event that would change this view.'],
				sources: [{ title: 'Example source', url: 'https://example.com/' }]
			};
		}
	};
}
