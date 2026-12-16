import { bindings, defineConfig, triggers } from 'cf/config';

import { anafSyncCron, invoiceExpiryCron } from './src/lib/server/schedules.ts';

export const d1 = {
	development: { id: 'e4384e63-26d1-4d67-8de2-b5936874e7f5' },
	production: {
		id: '9d642579-ed26-4db4-9ec5-2faff5c922fa',
		name: 'solivra_db'
	}
};

function getProductionBindings() {
	const ORIGIN = 'https://solivra.cnmkstudio.ro';
	const staticEnv = {
		ANAF_CLIENT_ID: bindings.text('2671443a556b916e729d251cafce8af16c1f151312921e6b'),
		ANAF_ENV: bindings.text('prod'),
		ANAF_REDIRECT_URI: bindings.text(`${ORIGIN}/api/anaf/callback`),
		EMAIL_FROM_ADDRESS: bindings.text('solivra@notify.cnmkstudio.ro'),
		GOOGLE_CLIENT_ID: bindings.text(
			'789689838163-ov66n59vqedv2aafhd0dbi1nl9tgpnui.apps.googleusercontent.com'
		),
		INITIAL_ADMIN_EMAIL: bindings.text('iordachescu2001@gmail.com'),
		ORIGIN: bindings.text(ORIGIN),
		PUBLIC_TURNSTILE_SITE_KEY: bindings.text('0x4AAAAAAGesnTMddF_-klxK'),
		PUBLIC_VAPID_KEY: bindings.text(
			'BBnX3zwlnAngNfBFhQyoFdukZUEhXyP3QdGvYa3wTXpmr0xqlDc_OP6rc-AFiyKS4zQph28pOk4cF5hcurTLxpo'
		),
		VAPID_SUBJECT: bindings.text('mailto:solivra@notify.cnmkstudio.ro')
	};

	return {
		...staticEnv,
		ANAF_CLIENT_SECRET: bindings.secret(),
		ANAF_TOKEN_ENCRYPTION_KEY: bindings.secret(),
		GOOGLE_CLIENT_SECRET: bindings.secret(),
		TURNSTILE_SECRET: bindings.secret(),
		VAPID_PRIVATE_KEY: bindings.secret()
	};
}

export default defineConfig(function configure({ mode }) {
	const production = mode === undefined || mode === 'production';

	return {
		accountId: 'be81cf884d08084985663aa8eeb66031',
		worker: {
			assets: {
				htmlHandling: 'none'
			},
			cache: { enabled: true },
			compatibilityDate: '2026-12-01',
			compatibilityFlags: ['global_fetch_strictly_public', 'nodejs_als', 'nodejs_compat'],
			domains: ['solivra.cnmkstudio.ro'],
			env: {
				...(production && getProductionBindings()),
				...(mode === 'test' && {
					EMAIL_FROM_ADDRESS: bindings.text('no-reply@example.com'),
					INITIAL_ADMIN_EMAIL: bindings.text('admin@example.com'),
					ORIGIN: bindings.text('http://localhost:4173')
				}),
				ASSETS: bindings.assets(),
				BETTER_AUTH_SECRET: bindings.secret(),
				DB: bindings.d1({
					...(production ? d1.production : d1.development),
					dev: {
						remote: true
					}
				}),
				EMAIL: bindings.sendEmail({
					dev: {
						remote: true
					}
				}),
				FILES: bindings.r2({
					dev: {
						remote: true
					},
					jurisdiction: 'eu',
					name: production ? 'solivra-files' : 'solivra-dev-files'
				}),
				PUBLIC_LOG_LEVEL: bindings.text('info'),
				PUBLIC_LOG_PRETTY: bindings.text('false')
			},
			name: 'solivra',
			observability: {
				enabled: true,
				headSamplingRate: 1,
				logs: {
					enabled: true,
					headSamplingRate: 1,
					invocationLogs: false,
					persist: true
				},
				traces: {
					enabled: true,
					headSamplingRate: 0.1,
					persist: true
				}
			},
			placement: { mode: 'smart' },
			previewUrls: false,
			triggers: [
				triggers.scheduled({ schedule: anafSyncCron }),
				triggers.scheduled({ schedule: invoiceExpiryCron })
			],
			workersDev: false
		}
	};
});
