import { fileURLToPath } from 'node:url';

function plugin(name: string, specifier: string) {
	return {
		name,
		specifier: fileURLToPath(import.meta.resolve(specifier))
	};
}

export const perfectionistPlugin = plugin('perfectionist', 'eslint-plugin-perfectionist');
export const sveltePlugin = plugin('svelte', 'eslint-plugin-svelte');
export const turboPlugin = plugin('turbo', 'eslint-plugin-turbo');
