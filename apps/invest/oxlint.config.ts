import { defineConfig } from 'oxlint';

import { oxlintBase } from '../../config/oxlint.base.ts';

export default defineConfig({
	...oxlintBase,
	overrides: [
		...(oxlintBase.overrides ?? []),
		{
			files: ['src/lib/test-utils/**'],
			rules: {
				'typescript/no-unsafe-type-assertion': 'off'
			}
		},
		{
			files: ['**/*.test.ts'],
			rules: {
				'typescript/no-non-null-assertion': 'off'
			}
		}
	],
	rules: {
		...oxlintBase.rules,
		'typescript/no-non-null-assertion': 'error'
	}
});
