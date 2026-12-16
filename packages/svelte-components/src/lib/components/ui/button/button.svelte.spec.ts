import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';

import Button from './button.svelte';

test('renders a link when an href is supplied', async () => {
	const { getByRole } = await render(Button, { 'aria-label': 'Account', href: '/account' });
	await expect.element(getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account');
});
