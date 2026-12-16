import { defineConfig } from 'oxlint';

import strictConfig from './oxlint/strict-config-file.ts';

export default defineConfig({
	...strictConfig,
	overrides: [
		{
			files: ['oxfmt/**/*.ts', 'oxlint/**/*.ts', 'oxlint.config.ts'],
			rules: {
				'perfectionist/sort-objects': 'off',
				'typescript/no-unnecessary-condition': 'off',
				'typescript/no-unsafe-assignment': 'off',
				'typescript/no-unsafe-call': 'off'
			}
		},
		...strictConfig.overrides
	]
});
