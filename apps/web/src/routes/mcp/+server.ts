import { requireMcpAuth } from '@better-auth/mcp';
import { hostHeaderValidationResponse } from '@modelcontextprotocol/server';
import { env } from 'cloudflare:workers';

import { invoiceReadScope, mcpReadScope } from '#lib/auth/oauth.js';
import { getAccountProfile } from '#lib/server/account/profile.js';
import { mcpResource } from '#lib/server/auth/oauth.js';
import { oauthClient } from '#lib/server/db/auth.generated.js';
import { getPrivateDb } from '#lib/server/db/index.js';
import { activeClient } from '#lib/server/integrations/access.js';
import { createSolivraMcpHandler } from '#lib/server/mcp/server.js';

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

	const resource = mcpResource(origin.origin);
	const response = await requireMcpAuth(
		auth,
		async (authorized, claims) => {
			const clientId = claims.azp;
			const userId = claims.sub;
			if (
				typeof clientId !== 'string' ||
				typeof userId !== 'string' ||
				!userId ||
				userId === clientId ||
				clientId !== claims.client_id
			) {
				return new Response(null, { status: 403 });
			}
			const db = getPrivateDb(env.DB);
			const [client] = await db
				.select({ id: oauthClient.clientId })
				.from(oauthClient)
				.where(activeClient(clientId))
				.limit(1);
			if (!client) return new Response(null, { status: 403 });
			const profile = await getAccountProfile(userId);
			if (!profile) return new Response(null, { status: 403 });

			if (authorized.method !== 'POST') {
				return new Response(null, { headers: { allow: 'POST' }, status: 405 });
			}
			// The SDK closes the per-request transport once a streamed result is consumed.
			const scopes = typeof claims.scope === 'string' ? claims.scope.split(' ') : [];
			return createSolivraMcpHandler({
				db,
				files: env.FILES,
				principal: scopes.includes(invoiceReadScope)
					? { clientId, kind: 'mcp', resource, userId }
					: undefined,
				profile: scopes.includes(mcpReadScope) ? profile : undefined
			}).fetch(authorized);
		},
		{
			isScopeSatisfied: (required, scopes) =>
				scopes.has(required) || (required === invoiceReadScope && scopes.has(mcpReadScope)),
			requiredScopes: [invoiceReadScope],
			resource
		}
	)(request);
	const headers = new Headers(response.headers);
	headers.set('cache-control', 'private, no-store');
	return new Response(response.body, { headers, status: response.status });
}

export const GET = handleMcp;
export const POST = handleMcp;
