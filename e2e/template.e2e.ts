import { expect, test } from '@playwright/test';

test.use({ locale: 'ro-RO' });

test('renders without D1 and remembers the selected language', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Bun venit în Solivra' })).toBeVisible();

	await page.getByRole('button', { name: 'English' }).click();
	await expect(page.getByRole('heading', { name: 'Welcome to Solivra' })).toBeVisible();
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');

	await page.getByRole('link', { name: 'Open account' }).click();
	await expect(page.getByText('Authentication is disabled')).toBeVisible();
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
	await page.goto('/');
	await page.getByRole('button', { name: 'Comută bara laterală' }).click();
	const sidebar = page.getByRole('dialog', { name: 'Navigare' });
	await expect(sidebar).toBeVisible();
	await sidebar.getByRole('link', { name: 'Cont' }).click();
	await expect(sidebar).toBeHidden();
	await expect(page.getByRole('heading', { exact: true, name: 'Cont' })).toBeVisible();
});
