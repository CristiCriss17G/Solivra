import type { Plugin } from 'vite';

import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { addWorkerExports } from '@oselvar/sveltekit-add-worker-exports';
import { email } from '@svelte-plugin/email/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { enhancedImages } from '@sveltejs/enhanced-img';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteDevtools } from '@sveltejs/vite-devtools-svelte';
import tailwindcss from '@tailwindcss/vite';
import { playwright } from '@vitest/browser-playwright';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

import configureCloudflare from './cloudflare.config.ts';
import { paraglideConfig } from './paraglide.config.js';

const localWorkerEnv: Plugin = {
	apply: (_config, { command, isPreview, mode }) =>
		command === 'serve' && !isPreview && mode !== 'test',
	config: {
		handler(config, { mode }) {
			// Adapter v10 supplies the Cloudflare defaults through process.env.
			// Load local overrides first so SvelteKit and the binding proxy see them.
			if (config.envDir === false) return;
			const envDir = resolve(config.root ?? process.cwd(), config.envDir ?? '.');
			const env = loadEnv(mode, envDir, '');
			const bindings = configureCloudflare({ isPreview: false, mode }).worker.env;
			for (const [name, binding] of Object.entries(bindings)) {
				if ((binding.type === 'text' || binding.type === 'secret') && env[name] !== undefined) {
					process.env[name] ??= env[name];
				}
			}
		},
		order: 'pre'
	},
	name: 'solivra:local-worker-env'
};

export default defineConfig(({ command, isPreview, mode }) => {
	const testing = process.env.VITEST === 'true';
	const anafDev = mode === 'anaf-dev' && command === 'serve' && !isPreview;
	return {
		devtools: testing ? false : { apply: 'serve', clientAuth: true },
		// Playwright supplies test bindings without reading the developer's dotenv files.
		envDir: !testing && mode === 'test' ? false : undefined,
		optimizeDeps: {
			// The initial scan can see a Paraglide facade left by the production build.
			exclude: ['virtual:paraglide']
		},
		plugins: [
			localWorkerEnv,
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
							persistState: { path: process.env.SOLIVRA_STATE_DIR ?? '.wrangler/state' },
							remoteBindings:
								!isPreview && !['anaf-dev', 'email-preview', 'production', 'test'].includes(mode)
						}),
				compilerOptions: {
					experimental: { async: true },
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				// The hook applies the form check with a narrow exception for machine OAuth POSTs.
				csrf: { trustedOrigins: ['*'] },
				experimental: { remoteFunctions: true },
				version: { pollInterval: 60_000 }
			}),
			// Keep the scheduled export in Worker builds without a second dev runtime.
			command === 'build' && addWorkerExports({ entryPoint: 'src/lib/server/index.ts' })
		],
		server: {
			watch: {
				ignored: ['**/.cloudflare/**', '**/.wrangler/state/**', '**/.wrangler/tmp/email/**']
			},
			...(anafDev && {
				host: 'localhost',
				https: {
					cert: readFileSync('.certs/localhost.pem'),
					key: readFileSync('.certs/localhost-key.pem')
				},
				port: 5173,
				strictPort: true
			})
		},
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
