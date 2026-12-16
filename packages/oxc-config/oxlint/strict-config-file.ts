import { defineConfig } from 'oxlint';

import strictConfig from './strict.ts';

export default defineConfig({
	...strictConfig,
	overrides: [
		{
			files: ['oxlint.config.ts'],
			rules: {
				'perfectionist/sort-objects': 'off'
			}
		},
		...(strictConfig.overrides ?? [])
	]
});
