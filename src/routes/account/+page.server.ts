import { PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';

import type { PageServerLoad } from './$types';

export function load({ locals, setHeaders, url }: Parameters<PageServerLoad>[0]) {
	setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });

	const { auth, user } = locals;
	return {
		enabled: Boolean(auth),
		google: Boolean(auth?.options.socialProviders?.google),
		linkError: url.searchParams.has('error'),
		siteKey: auth ? PUBLIC_TURNSTILE_SITE_KEY : undefined,
		user: user ? { email: user.email } : null
	};
}
