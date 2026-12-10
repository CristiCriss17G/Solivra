import type { Page } from '@playwright/test';

import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';

import { d1 } from '../cloudflare.config.ts';

test.use({ locale: 'ro-RO' });

test('requires approval and applies access changes to existing sessions', async ({
	baseURL,
	browser,
	page: admin
}) => {
	const memberContext = await browser.newContext({ baseURL, locale: 'ro-RO' });
	try {
		const member = await memberContext.newPage();
		const email = `member-${randomUUID()}@example.com`;
		await signIn(member, email);
		await expect(member.getByText('În așteptarea aprobării')).toBeVisible();
		expect((await member.request.get('/invoices', { maxRedirects: 0 })).status()).toBe(303);
		expect((await member.request.get('/entities', { maxRedirects: 0 })).status()).toBe(303);
		expect((await member.request.get('/api/account/profile')).status()).toBe(403);
		expect((await member.request.get('/api/anaf/invoices/test/archive')).status()).toBe(403);

		await signIn(admin, 'admin@example.com');
		await admin.setViewportSize({ height: 844, width: 390 });
		await admin.goto('/users');
		await expect(admin.locator('#svelte-announcer')).toBeAttached();
		const account = admin.getByRole('listitem').filter({ hasText: email });
		await expect(account).toBeVisible();
		expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
		await account.getByRole('button', { name: 'Aprobă accesul' }).click();
		await expect(account.getByText('Acces aprobat', { exact: false })).toBeVisible();
		await member.getByRole('button', { name: 'Verifică aprobarea' }).click();
		await expect(member.getByRole('button', { name: 'Adaugă o cheie de acces' })).toBeVisible();
		await member.setViewportSize({ height: 844, width: 390 });
		await member.goto('/invoices');
		await expect(member.locator('#svelte-announcer')).toBeAttached();
		await expect(member.getByRole('heading', { name: 'Facturi' })).toBeVisible();
		const direction = member.getByLabel('Direcție');
		await direction.selectOption('sent');
		await member.getByRole('button', { name: 'Filtrează' }).click();
		await expect(member).toHaveURL((url) => url.searchParams.get('direction') === 'sent');
		await expect(direction).toHaveValue('sent');
		await member.getByRole('main').getByRole('link', { exact: true, name: 'Entități' }).click();
		await expect(member.getByRole('heading', { name: 'Entități' })).toBeVisible();
		await expect(member.getByRole('button', { name: 'Adaugă entitatea' })).toHaveCount(0);
		const addEntity = await member.request.post('/entities?/add', {
			form: { cif: '12345678' },
			headers: { origin: baseURL ?? 'http://localhost:4173' }
		});
		expect(addEntity.status()).toBe(403);
		expect((await member.request.get('/users')).status()).toBe(403);
		expect((await member.request.get('/api/auth/admin/list-users')).status()).toBe(404);

		await account.getByRole('button', { name: 'Fă administrator' }).click();
		await expect(account.getByRole('button', { name: 'Schimbă în utilizator' })).toBeVisible();
		expect((await member.request.get('/users')).status()).toBe(200);

		await account.getByRole('button', { name: 'Retrage accesul' }).click();
		await expect(account.getByRole('button', { name: 'Aprobă accesul' })).toBeVisible();
		expect((await member.request.get('/api/account/profile')).status()).toBe(403);
		expect((await member.request.get('/users', { maxRedirects: 0 })).status()).toBe(303);
	} finally {
		await memberContext.close();
	}
});

async function signIn(page: Page, email: string) {
	const token = randomUUID();
	const identifier = `magic-link:${createHash('sha256').update(token).digest('base64url')}`;
	const payload = JSON.stringify({ email, type: 'magic-link' });
	const query = `insert into verification (id, identifier, value, expires_at) values ('${randomUUID()}', '${identifier}', '${payload}', ${Date.now() + 60_000})`;

	execFileSync(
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
		{ stdio: 'pipe' }
	);
	await page.goto(`/api/auth/magic-link/verify?token=${token}&callbackURL=%2Faccount`);
	await expect(page).toHaveURL('/account');
}
