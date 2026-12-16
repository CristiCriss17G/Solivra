import { defineConfig } from 'oxfmt';

export default defineConfig({
	ignorePatterns: [
		'package-lock.json',
		'pnpm-lock.yaml',
		'yarn.lock',
		'bun.lock',
		'bun.lockb',
		'/static/'
	],
	printWidth: 100,
	singleQuote: true,
	sortImports: {
		groups: [
			'type-import',
			['value-builtin', 'value-external'],
			'type-internal',
			'value-internal',
			['type-parent', 'type-sibling', 'type-index'],
			['value-parent', 'value-sibling', 'value-index'],
			'unknown'
		]
	},
	sortPackageJson: true,
	trailingComma: 'none',
	useTabs: true
});
