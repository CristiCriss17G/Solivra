import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { email } from '@svelte-plugin/email/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { enhancedImages } from '@sveltejs/enhanced-img';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteDevtools } from '@sveltejs/vite-devtools-svelte';
import tailwindcss from '@tailwindcss/vite';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

import { paraglideConfig } from './paraglide.config.js';

export default defineConfig(({ mode }) => {
	const testing = process.env.VITEST === 'true';
	return {
		devtools: testing ? false : { apply: 'serve', clientAuth: true },
		plugins: [
			svelteDevtools(),
			enhancedImages(),
			tailwindcss(),
			paraglideVitePlugin(paraglideConfig),
			email({
				dir: 'src/emails',
				forgiving: { wrap: false },
				preview: { enabled: mode === 'email-preview', port: 3100 },
				tailwind: false
			}),
			sveltekit({
				// Vitest uses its own Node and browser projects without starting a Worker proxy.
				adapter: testing
					? undefined
					: adapter({
							platformProxy: {
								remoteBindings: !['email-preview', 'local-dev', 'test'].includes(mode)
							}
						}),
				compilerOptions: {
					experimental: { async: true },
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				experimental: { remoteFunctions: true },
				version: { pollInterval: 60_000 }
			})
		],
		ssr: {
			// LayerChart ships internal `.svelte` modules that must be transformed by Vite during SSR.
			noExternal: ['layerchart']
		},
		test: {
			expect: { requireAssertions: true },
			projects: [
				{
					test: {
						browser: {
							enabled: true,
							instances: [{ browser: 'chromium', headless: true }],
							provider: playwright()
						},
						exclude: ['src/lib/server/**'],
						include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
						name: 'client'
					}
				},
				{
					test: {
						environment: 'node',
						exclude: ['src/**/*.svelte.{test,spec}.{js,ts}'],
						include: ['src/**/*.{test,spec}.{js,ts}'],
						name: 'server'
					}
				}
			]
		}
	};
});
