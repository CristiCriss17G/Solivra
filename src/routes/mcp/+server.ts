import { requireMcpAuth } from '@better-auth/mcp';
import { hostHeaderValidationResponse } from '@modelcontextprotocol/server';

import { mcpReadScope } from '#lib/auth/oauth.js';
import { getAccountProfile } from '#lib/server/account/profile.js';
import { mcpResource } from '#lib/server/auth/oauth.js';
import { createAccountMcpHandler } from '#lib/server/mcp/server.js';

import type { RequestHandler } from './$types';

async function handleMcp({ locals, request, url }: Parameters<RequestHandler>[0]) {
	const { auth } = locals;
	if (!auth) return new Response(null, { status: 404 });

	const origin = new URL(auth.options.baseURL);
	const hostError = hostHeaderValidationResponse(request, [origin.hostname]);
	if (hostError) return hostError;
	const requestOrigin = request.headers.get('origin');
	if (url.origin !== origin.origin || (requestOrigin !== null && requestOrigin !== origin.origin)) {
		return new Response(null, { status: 403 });
	}

	const response = await requireMcpAuth(
		auth,
		async (authorized, claims) => {
			if (typeof claims.sub !== 'string' || !claims.sub) {
				return new Response(null, { status: 403 });
			}
			const profile = await getAccountProfile(claims.sub);
			if (!profile) return new Response(null, { status: 403 });

			if (authorized.method !== 'POST') {
				return new Response(null, { headers: { allow: 'POST' }, status: 405 });
			}
			// The SDK closes the per-request transport once a streamed result is consumed.
			return createAccountMcpHandler(profile).fetch(authorized);
		},
		{ requiredScopes: [mcpReadScope], resource: mcpResource(origin.origin) }
	)(request);
	const headers = new Headers(response.headers);
	headers.set('cache-control', 'private, no-store');
	return new Response(response.body, { headers, status: response.status });
}

export const GET = handleMcp;
export const POST = handleMcp;
