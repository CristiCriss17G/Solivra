import { expect, test } from '@playwright/test';

test.use({ locale: 'ro-RO' });

test('requires authentication and remembers the selected language', async ({ page, request }) => {
	const response = await request.get('/', { maxRedirects: 0 });
	expect(response.status()).toBe(303);
	expect(new URL(response.headers().location, response.url()).pathname).toBe('/account');

	await page.goto('/');
	await expect(page).toHaveURL('/account');
	await expect(page.getByRole('heading', { exact: true, name: 'Cont' })).toBeVisible();

	await page.getByRole('button', { name: 'English' }).click();
	await expect(page.getByRole('heading', { exact: true, name: 'Account' })).toBeVisible();
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');

	const magicLink = await request.post('/api/auth/sign-in/magic-link', { data: {} });
	expect(magicLink.status()).toBe(400);
	expect(magicLink.headers()['content-type']).toContain('application/json');
});

test('serves the installable app assets', async ({ request }) => {
	const response = await request.get('/manifest.webmanifest');
	expect(response.ok()).toBe(true);
	const manifest = await response.json();
	expect(manifest.name).toBe('Solivra');
	expect(manifest.display).toBe('standalone');
	for (const { src } of manifest.icons) {
		expect((await request.get('/' + src)).ok()).toBe(true);
	}
	expect((await request.get('/service-worker.js')).ok()).toBe(true);
	expect((await request.get('/offline.html')).ok()).toBe(true);
});

test('closes the mobile sidebar after navigation', async ({ page }) => {
	await page.setViewportSize({ height: 844, width: 390 });
	await page.goto('/account');
	await page.getByRole('button', { name: 'Comută bara laterală' }).click();
	const sidebar = page.getByRole('dialog', { name: 'Navigare' });
	await expect(sidebar).toBeVisible();
	await sidebar.getByRole('link', { name: 'Acasă' }).click();
	await expect(sidebar).toBeHidden();
	await expect(page).toHaveURL('/account');
	await expect(page.getByRole('heading', { exact: true, name: 'Cont' })).toBeVisible();
});
