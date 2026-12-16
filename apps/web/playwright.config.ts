import { defineConfig } from '@playwright/test';
import { randomBytes } from 'node:crypto';

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	use: { baseURL: 'http://localhost:4173' },
	webServer: {
		command: [
			'bun run build --mode test',
			'bun run db:migrate:local',
			'bun run preview --mode test'
		].join(' && '),
		env: {
			BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
			SOLIVRA_STATE_DIR: '.cloudflare/state/e2e'
		},
		url: 'http://localhost:4173'
	}
});
