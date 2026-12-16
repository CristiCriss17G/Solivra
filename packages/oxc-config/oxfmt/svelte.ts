import { defineConfig } from 'oxfmt';

export default defineConfig({
	useTabs: true,
	singleQuote: true,
	trailingComma: 'none',
	printWidth: 100,
	sortTailwindcss: {
		stylesheet: './src/routes/layout.css',
		functions: ['clsx', 'cn'],
		preserveWhitespace: true
	},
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
	sortPackageJson: {
		sortScripts: true
	},
	ignorePatterns: [
		'**/.agents/**',
		'**/.gemini/**',
		'**/.github/**',
		'**/.vscode/**',
		'package-lock.json',
		'pnpm-lock.yaml',
		'yarn.lock',
		'bun.lock',
		'bun.lockb',
		'**/test-results/**',
		'**/playwright-report/**',
		'/static/'
	],
	svelte: true
});
