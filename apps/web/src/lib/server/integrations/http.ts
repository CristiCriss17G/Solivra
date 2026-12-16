import { requireMcpAuth } from '@better-auth/mcp';
import { env } from 'cloudflare:workers';

import { invoiceReadScope } from '#lib/auth/oauth.js';

import type { Database } from '../db/database.js';

import { invoiceApiResource } from '../auth/oauth.js';
import { getPrivateDb } from '../db/index.js';
import { integrationCanRead, type IntegrationPrincipal } from './access.js';

const privateHeaders = {
	'cache-control': 'private, no-store',
	'x-content-type-options': 'nosniff'
};

export function invoiceApiJson(data: unknown, status = 200, challenge?: null | string) {
	const headers = new Headers(privateHeaders);
	if (challenge) headers.set('www-authenticate', challenge);
	return Response.json(data, { headers, status });
}

export async function withInvoiceApi(
	locals: App.Locals,
	request: Request,
	handle: (db: Database, principal: IntegrationPrincipal) => Promise<Response>
) {
	const resource = invoiceApiResource(locals.auth.options.baseURL);
	const response = await requireMcpAuth(
		locals.auth,
		async (_request, claims) => {
			const id = claims.azp;
			if (typeof id !== 'string' || claims.client_id !== id || claims.sub !== id) {
				return invoiceApiJson({ error: 'forbidden' }, 403);
			}
			const db = getPrivateDb(env.DB);
			const principal = { clientId: id, kind: 'api' } as const;
			if (!(await integrationCanRead(db, principal).limit(1)).length)
				return invoiceApiJson({ error: 'forbidden' }, 403);
			return handle(db, principal);
		},
		{ requiredScopes: [invoiceReadScope], resource }
	)(request);
	const challenge = response.headers.get('www-authenticate');
	if (challenge) {
		await response.body?.cancel();
		const error = response.status === 401 ? 'invalid_token' : 'insufficient_scope';
		return invoiceApiJson({ error }, response.status, challenge);
	}
	return response;
}
