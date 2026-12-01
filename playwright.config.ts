import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	use: { baseURL: 'http://localhost:4173' },
	webServer: {
		command: 'bun run build && bun run preview --local --var AUTH_ENABLED:false',
		url: 'http://localhost:4173'
	}
});
