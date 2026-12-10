import { expect, test } from '@playwright/test';

test.use({ locale: 'ro-RO' });

test('requires authentication and remembers the selected language', async ({ page, request }) => {
	const response = await request.get('/', { maxRedirects: 0 });
	expect(response.status()).toBe(303);
	expect(new URL(response.headers().location, response.url()).pathname).toBe('/account');

	await page.goto('/');
	await expect(page).toHaveURL('/account');
	await expect(page.getByRole('heading', { exact: true, name: 'Cont' })).toBeVisible();
	await expect(page.locator('#svelte-announcer')).toBeAttached();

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
	await expect(page.locator('#svelte-announcer')).toBeAttached();
	await page.getByRole('button', { name: 'Comută bara laterală' }).click();
	const sidebar = page.getByRole('dialog', { name: 'Navigare' });
	await expect(sidebar).toBeVisible();
	await sidebar.getByRole('link', { name: 'Cont' }).click();
	await expect(sidebar).toBeHidden();
	await expect(page).toHaveURL('/account');
	await expect(page.getByRole('heading', { exact: true, name: 'Cont' })).toBeVisible();
});

test('collapses the desktop sidebar to an accessible icon rail', async ({ page }) => {
	await page.setViewportSize({ height: 900, width: 1440 });
	await page.goto('/account');
	// The server-rendered toggle is visible before SvelteKit attaches its handlers.
	const announcer = page.locator('#svelte-announcer');
	await expect(announcer).toBeAttached();
	const sidebar = page.locator('[data-slot="sidebar"][data-state]');
	const toggle = page.getByRole('button', { name: 'Comută bara laterală' });
	const account = sidebar.getByRole('link', { name: 'Cont' });
	await expect(sidebar).toHaveAttribute('data-state', 'expanded');

	await toggle.click();
	await expect(sidebar).toHaveAttribute('data-collapsible', 'icon');
	await expect(sidebar.locator('[data-slot="sidebar-gap"]')).toHaveCSS('width', '48px');
	await expect(account).toBeVisible();
	await expect(account.getByText('Cont')).toBeHidden();
	await page.keyboard.press('Shift+Tab');
	await expect(account).toBeFocused();
	await expect(page.getByRole('tooltip')).toHaveText('Cont');

	await page.reload();
	await expect(announcer).toBeAttached();
	await expect(sidebar).toHaveAttribute('data-collapsible', 'icon');
	await toggle.click();
	await expect(account.getByText('Cont')).toBeVisible();
});
