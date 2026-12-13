import { invoiceReadScope } from '#lib/auth/oauth.js';
import { invoiceApiResource } from '#lib/server/auth/oauth.js';

import type { RequestHandler } from './$types';

export async function GET({ locals, params, request, url }: Parameters<RequestHandler>[0]) {
	const { auth } = locals;
	if (!auth || url.origin !== auth.options.baseURL) return new Response(null, { status: 404 });
	if (params.metadata === 'oauth-protected-resource/api/v1') {
		const ctx = await auth.$context;
		const response = Response.json(
			{
				authorization_servers: [ctx.baseURL],
				bearer_methods_supported: ['header'],
				resource: invoiceApiResource(url.origin),
				scopes_supported: [invoiceReadScope]
			},
			{ headers: { 'cache-control': 'public, max-age=300' } }
		);
		if (request.method === 'HEAD') return new Response(null, { headers: response.headers });
		return response;
	}
	return auth.handler(request);
}

export const HEAD = GET;
