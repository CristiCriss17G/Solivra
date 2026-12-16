import { perfectionistPlugin, turboPlugin } from '@repo/oxc-config/oxlint/plugins';
import { defineConfig } from 'oxlint';

export default defineConfig({
	categories: {
		correctness: 'off'
	},
	env: {
		builtin: true,
		es2024: true,
		jest: true,
		'shared-node-browser': true
	},
	globals: {
		__dirname: 'off',
		__filename: 'off',
		addEventListener: 'readonly',
		Buffer: 'readonly',
		clearImmediate: 'readonly',
		exports: 'off',
		global: 'readonly',
		module: 'off',
		process: 'readonly',
		require: 'off',
		setImmediate: 'readonly'
	},
	ignorePatterns: ['dist/**'],
	jsPlugins: [turboPlugin, perfectionistPlugin],
	options: {
		typeAware: true
	},
	overrides: [
		{
			files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'],
			rules: {
				'constructor-super': 'off',
				'getter-return': 'off',
				'no-class-assign': 'off',
				'no-const-assign': 'off',
				'no-dupe-class-members': 'off',
				'no-dupe-keys': 'off',
				'no-func-assign': 'off',
				'no-import-assign': 'off',
				'no-new-native-nonconstructor': 'off',
				'no-obj-calls': 'off',
				'no-redeclare': 'off',
				'no-setter-return': 'off',
				'no-this-before-super': 'off',
				'no-undef': 'off',
				'no-unreachable': 'off',
				'no-unsafe-negation': 'off',
				'no-var': 'error',
				'no-with': 'off',
				'prefer-rest-params': 'error',
				'prefer-spread': 'error'
			}
		}
	],
	plugins: ['unicorn', 'typescript', 'node', 'import'],
	rules: {
		'func-style': ['error', 'declaration', { allowArrowFunctions: false }],
		'constructor-super': 'error',
		curly: ['error', 'all'],
		'for-direction': 'error',
		'getter-return': 'error',
		'import/consistent-type-specifier-style': ['error', 'prefer-top-level'],
		'import/no-duplicates': 'error',
		'no-array-constructor': 'error',
		'no-async-promise-executor': 'error',
		'no-case-declarations': 'error',
		'no-class-assign': 'error',
		'no-compare-neg-zero': 'error',
		'no-cond-assign': 'error',
		'no-const-assign': 'error',
		'no-constant-binary-expression': 'error',
		'no-constant-condition': 'error',
		'no-control-regex': 'error',
		'no-debugger': ['error'],
		'no-delete-var': 'error',
		'no-dupe-class-members': 'error',
		'no-dupe-else-if': 'error',
		'no-dupe-keys': 'error',
		'no-duplicate-case': 'error',
		'no-empty': [
			'warn',
			{
				allowEmptyCatch: true
			}
		],
		'no-empty-character-class': 'error',
		'no-empty-function': [
			'error',
			{
				allow: ['arrowFunctions']
			}
		],
		'no-empty-pattern': 'error',
		'no-empty-static-block': 'error',
		'no-ex-assign': 'error',
		'no-extra-boolean-cast': 'error',
		'no-fallthrough': 'error',
		'no-func-assign': 'error',
		'no-global-assign': 'error',
		'no-import-assign': 'error',
		'no-invalid-regexp': 'error',
		'no-irregular-whitespace': 'error',
		'no-loss-of-precision': 'error',
		'no-misleading-character-class': 'error',
		'no-new-native-nonconstructor': 'error',
		'no-nested-ternary': 'error',
		'no-nonoctal-decimal-escape': 'error',
		'no-obj-calls': 'error',
		'no-prototype-builtins': 'error',
		'no-redeclare': 'error',
		'no-regex-spaces': 'error',
		'no-self-assign': 'error',
		'no-setter-return': 'error',
		'no-shadow-restricted-names': 'error',
		'no-sparse-arrays': 'error',
		'no-this-before-super': 'error',
		'no-unassigned-vars': 'error',
		'no-undef': 'error',
		'no-unreachable': 'error',
		'no-unsafe-finally': 'error',
		'no-unsafe-negation': 'error',
		'no-unsafe-optional-chaining': 'error',
		'no-unused-labels': 'error',
		'no-unused-private-class-members': 'error',
		'no-unused-vars': [
			'warn',
			{
				args: 'all',
				argsIgnorePattern: '^_',
				caughtErrors: 'all',
				caughtErrorsIgnorePattern: '^_',
				destructuredArrayIgnorePattern: '^_',
				ignoreRestSiblings: true,
				varsIgnorePattern: '^_'
			}
		],
		'no-useless-assignment': 'error',
		'no-useless-backreference': 'error',
		'no-useless-catch': 'error',
		'no-useless-constructor': 'error',
		'no-with': 'error',
		'node/no-exports-assign': 'error',
		'perfectionist/sort-array-includes': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-classes': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-decorators': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-enums': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-export-attributes': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-exports': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-heritage-clauses': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-import-attributes': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-interfaces': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-intersection-types': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-jsx-props': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-maps': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-modules': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-named-exports': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-named-imports': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-object-types': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-objects': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-sets': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-switch-case': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-union-types': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'perfectionist/sort-variable-declarations': [
			'error',
			{
				order: 'asc',
				type: 'natural'
			}
		],
		'prefer-const': [
			'warn',
			{
				destructuring: 'all'
			}
		],
		'preserve-caught-error': 'error',
		'require-yield': 'error',
		'turbo/no-undeclared-env-vars': 'warn',
		'typescript/adjacent-overload-signatures': 'error',
		'typescript/array-type': 'error',
		'typescript/await-thenable': 'error',
		'typescript/ban-ts-comment': [
			'error',
			{
				minimumDescriptionLength: 10
			}
		],
		'typescript/ban-tslint-comment': 'error',
		'typescript/class-literal-property-style': 'error',
		'typescript/consistent-generic-constructors': 'error',
		'typescript/consistent-indexed-object-style': 'error',
		'typescript/consistent-type-assertions': 'error',
		'typescript/consistent-type-definitions': 'error',
		'typescript/consistent-type-imports': [
			'error',
			{
				prefer: 'type-imports'
			}
		],
		'typescript/dot-notation': 'error',
		'typescript/no-array-delete': 'error',
		'typescript/no-base-to-string': [
			'error',
			{
				ignoredTypeNames: ['Error', 'RegExp', 'URL', 'URLSearchParams']
			}
		],
		'typescript/no-confusing-non-null-assertion': 'error',
		'typescript/no-confusing-void-expression': 'error',
		'typescript/no-deprecated': 'error',
		'typescript/no-duplicate-enum-values': 'error',
		'typescript/no-duplicate-type-constituents': 'error',
		'typescript/no-dynamic-delete': 'error',
		'typescript/no-explicit-any': 'warn',
		'typescript/no-extra-non-null-assertion': 'error',
		'typescript/no-extraneous-class': 'error',
		'typescript/no-floating-promises': 'error',
		'typescript/no-for-in-array': 'error',
		'typescript/no-implied-eval': 'error',
		'typescript/no-invalid-void-type': 'error',
		'typescript/no-meaningless-void-operator': 'error',
		'typescript/no-misused-new': 'error',
		'typescript/no-misused-promises': 'error',
		'typescript/no-misused-spread': 'error',
		'typescript/no-mixed-enums': 'error',
		'typescript/no-namespace': 'error',
		'typescript/no-non-null-asserted-nullish-coalescing': 'error',
		'typescript/no-non-null-asserted-optional-chain': 'error',
		'typescript/no-non-null-assertion': 'error',
		'typescript/no-redundant-type-constituents': 'error',
		'typescript/no-this-alias': 'error',
		'typescript/no-unnecessary-boolean-literal-compare': 'error',
		'typescript/no-unnecessary-condition': 'error',
		'typescript/no-unnecessary-template-expression': 'error',
		'typescript/no-unnecessary-type-arguments': 'error',
		'typescript/no-unnecessary-type-assertion': 'error',
		'typescript/no-unnecessary-type-constraint': 'error',
		'typescript/no-unnecessary-type-conversion': 'error',
		'typescript/no-unnecessary-type-parameters': 'error',
		'typescript/no-unsafe-argument': 'error',
		'typescript/no-unsafe-assignment': 'error',
		'typescript/no-unsafe-call': 'error',
		'typescript/no-unsafe-declaration-merging': 'error',
		'typescript/no-unsafe-enum-comparison': 'error',
		'typescript/no-unsafe-member-access': 'error',
		'typescript/no-unsafe-return': 'error',
		'typescript/no-unsafe-unary-minus': 'error',
		'typescript/no-useless-default-assignment': 'error',
		'typescript/no-wrapper-object-types': 'error',
		'typescript/non-nullable-type-assertion-style': 'error',
		'typescript/only-throw-error': 'error',
		'typescript/prefer-as-const': 'error',
		'typescript/prefer-find': 'error',
		'typescript/prefer-for-of': 'error',
		'typescript/prefer-function-type': 'error',
		'typescript/prefer-includes': 'error',
		'typescript/prefer-literal-enum-member': 'error',
		'typescript/prefer-namespace-keyword': 'error',
		'typescript/prefer-nullish-coalescing': 'error',
		'typescript/prefer-optional-chain': 'error',
		'typescript/prefer-promise-reject-errors': 'error',
		'typescript/prefer-reduce-type-parameter': 'error',
		'typescript/prefer-regexp-exec': 'error',
		'typescript/prefer-return-this-type': 'error',
		'typescript/prefer-string-starts-ends-with': 'error',
		'typescript/related-getter-setter-pairs': 'error',
		'typescript/require-await': 'error',
		'typescript/restrict-plus-operands': [
			'error',
			{
				allowAny: false,
				allowBoolean: false,
				allowNullish: false,
				allowNumberAndString: false,
				allowRegExp: false
			}
		],
		'typescript/restrict-template-expressions': [
			'error',
			{
				allow: [
					{
						from: 'lib',
						name: ['Error', 'URL', 'URLSearchParams']
					}
				],
				allowAny: true,
				allowBoolean: true,
				allowNullish: true,
				allowNumber: true,
				allowRegExp: true
			}
		],
		'typescript/return-await': ['error', 'error-handling-correctness-only'],
		'typescript/triple-slash-reference': 'error',
		'typescript/unbound-method': 'error',
		'typescript/unified-signatures': 'error',
		'typescript/use-unknown-in-catch-callback-variable': 'error',
		'use-isnan': 'error',
		'valid-typeof': 'error'
	}
});
