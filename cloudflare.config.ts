import { bindings, defineConfig, triggers } from 'cf/config';

import { anafSyncCron, invoiceExpiryCron } from './src/lib/server/schedules.ts';

export const d1 = {
	development: { id: 'e4384e63-26d1-4d67-8de2-b5936874e7f5' },
	production: { id: '9d642579-ed26-4db4-9ec5-2faff5c922fa', name: 'solivra_db' }
};

export default defineConfig(function configure({ mode }) {
	const production = mode === undefined || mode === 'production';

	return {
		accountId: 'be81cf884d08084985663aa8eeb66031',
		worker: {
			assets: {
				htmlHandling: 'none'
			},
			compatibilityDate: '2026-12-01',
			compatibilityFlags: ['global_fetch_strictly_public', 'nodejs_als', 'nodejs_compat'],
			env: {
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
			previewUrls: false,
			triggers: [
				triggers.scheduled({ schedule: anafSyncCron }),
				triggers.scheduled({ schedule: invoiceExpiryCron })
			],
			workersDev: true
		}
	};
});
