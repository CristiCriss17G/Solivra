import { defineConfig } from '@playwright/test';
import { randomBytes } from 'node:crypto';

const persistence = '.wrangler/state/e2e';

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	use: { baseURL: 'http://localhost:4173' },
	webServer: {
		command: [
			'bun run build',
			`bun run db:migrate:local --persist-to ${persistence}`,
			`bun run preview --local --persist-to ${persistence} --env-file .env.example --var ORIGIN:http://localhost:4173 --var EMAIL_FROM_ADDRESS:no-reply@example.com --var INITIAL_ADMIN_EMAIL:admin@example.com`
		].join(' && '),
		env: { BETTER_AUTH_SECRET: randomBytes(32).toString('hex'), ORIGIN: 'http://localhost:4173' },
		url: 'http://localhost:4173'
	}
});
