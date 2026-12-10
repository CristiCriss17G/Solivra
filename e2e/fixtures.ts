import type { Page } from '@playwright/test';

import { expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { v7 as uuidv7 } from 'uuid';

import { d1 } from '../cloudflare.config.ts';

export function runSql(query: string) {
	return execFileSync(
		'bun',
		[
			'run',
			'cf',
			'd1',
			'raw',
			d1.development.id,
			'--local',
			'--persist-to',
			'.cloudflare/state/e2e',
			'--sql',
			query
		],
		{ encoding: 'utf8' }
	);
}

export async function signIn(page: Page, email: string) {
	const token = randomBytes(32).toString('base64url');
	const identifier = `magic-link:${createHash('sha256').update(token).digest('base64url')}`;
	const payload = JSON.stringify({ email, type: 'magic-link' });
	runSql(
		`insert into verification (id, identifier, value, expires_at) values ('${uuidv7()}', '${identifier}', '${payload}', ${Date.now() + 60_000})`
	);
	await page.goto(`/api/auth/magic-link/verify?token=${token}&callbackURL=%2Faccount`);
	await expect(page).toHaveURL('/account');
}
