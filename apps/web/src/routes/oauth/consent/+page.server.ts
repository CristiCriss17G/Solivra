import { error, fail, redirect } from '@sveltejs/kit';

import { signedOAuthQuery } from '#lib/auth/oauth.js';

import type { Actions, PageServerLoad } from './$types';

export async function load({ locals, request, setHeaders, url }: Parameters<PageServerLoad>[0]) {
	setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });
	const { auth, user } = locals;
	if (!auth) error(404);
	const oauthQuery = signedOAuthQuery(url.searchParams);
	const clientId = url.searchParams.get('client_id');
	if (!oauthQuery || !clientId) error(400, 'Invalid authorization request.');
	if (!user) redirect(303, `/account?${oauthQuery}`);

	const client = await auth.api
		.getOAuthClientPublicPrelogin({
			body: { client_id: clientId, oauth_query: oauthQuery },
			headers: request.headers
		})
		.catch(() => undefined);
	if (!client) error(400, 'Authorization request expired or is invalid.');
	return {
		clientName: client.client_name || clientId,
		oauthQuery,
		scopes: (url.searchParams.get('scope') ?? '').split(/\s+/).filter(Boolean)
	};
}

export const actions = {
	default: async ({ locals, request }) => {
		const { auth, user } = locals;
		if (!auth || !user) error(401);
		const form = await request.formData();
		const oauthQuery = form.get('oauthQuery');
		const decision = form.get('decision');
		if (
			typeof oauthQuery !== 'string' ||
			oauthQuery.length > 16_000 ||
			(decision !== 'allow' && decision !== 'deny')
		) {
			return fail(400, { consentError: true });
		}

		// Better Auth validates the signed request and supplies the registered redirect.
		const result = await auth.api
			.oauth2Consent({
				body: { accept: decision === 'allow', oauth_query: oauthQuery },
				headers: request.headers
			})
			.catch(() => undefined);
		if (!result?.url) return fail(400, { consentError: true });
		redirect(303, result.url, { external: true });
	}
} satisfies Actions;
