import { error } from '@sveltejs/kit';

import { signedOAuthQuery } from '#lib/auth/oauth.js';

import type { RequestHandler } from './$types';

export async function GET({ locals, request, url }: Parameters<RequestHandler>[0]) {
	const headers = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };
	const { auth, user } = locals;
	if (!auth) return new Response(null, { headers, status: 404 });
	const query = signedOAuthQuery(url.searchParams);
	if (!query)
		error(400, 'Invalid authorization request. Restart the connection from your MCP client.');
	if (!user)
		return new Response(null, {
			headers: { ...headers, location: `/account?${query}` },
			status: 303
		});

	const target = await auth.api
		.oauth2Continue({
			body: { oauth_query: query, selected: true },
			headers: request.headers
		})
		.catch(() => undefined);
	if (!target?.url) error(400, 'Authorization request expired or is invalid.');
	const destination = new URL(target.url, url);
	if (destination.origin === url.origin && destination.pathname === '/account') {
		error(400, 'Sign-in must be restarted from your MCP client.');
	}
	return new Response(null, { headers: { ...headers, location: destination.href }, status: 303 });
}
