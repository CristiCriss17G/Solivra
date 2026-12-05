import { PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';
import { error, fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import {
	AnafApiError,
	createAuthorizeUrl,
	listMessages,
	normalizeCif,
	testConnection
} from '#lib/server/anaf/client.js';
import { getAnafConfig, getAnafContext } from '#lib/server/anaf/config.js';
import {
	beginAuthorization,
	getAccessToken,
	getConnectionStatus
} from '#lib/server/anaf/storage.js';

import type { Actions, PageServerLoad } from './$types';

const callbackStatus = z.enum(['connected', 'cancelled', 'failed', 'invalid']);

export async function load({ locals, setHeaders, url }: Parameters<PageServerLoad>[0]) {
	setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });

	const { auth, user } = locals;
	const config = user && getAnafConfig();
	const status = config
		? await getConnectionStatus(env.DB, user.id, config.clientId)
		: ('unconfigured' as const);
	return {
		anaf: { callback: callbackStatus.safeParse(url.searchParams.get('anaf')).data, status },
		enabled: Boolean(auth),
		google: Boolean(auth?.options.socialProviders?.google),
		linkError: url.searchParams.has('error'),
		siteKey: auth ? PUBLIC_TURNSTILE_SITE_KEY : undefined,
		user: user ? { email: user.email } : null
	};
}

export const actions = {
	connectAnaf: async ({ locals }) => {
		const { config, sessionId } = requireAnafContext(locals);
		const state = await beginAuthorization(env.DB, sessionId, config.clientId);
		redirect(303, createAuthorizeUrl(config, state), { external: ['https://logincert.anaf.ro'] });
	},
	listAnaf: async ({ locals, request }) => {
		const context = requireAnafContext(locals);
		const cif = normalizeCif((await request.formData()).get('cif'));
		if (!cif) return fail(400, { anafResult: { kind: 'error', reason: 'invalid_cif' } as const });

		return runAnafCheck(context, async (accessToken) => ({
			anafResult: { cif, kind: 'messages', messages: await listMessages(accessToken, cif) } as const
		}));
	},
	testAnaf: ({ locals }) =>
		runAnafCheck(requireAnafContext(locals), async (accessToken) => {
			await testConnection(accessToken);
			return { anafResult: { kind: 'reachable' } as const };
		})
} satisfies Actions;

function requireAnafContext(locals: App.Locals) {
	if (!locals.user || !locals.session) error(401);
	const context = getAnafContext(locals);
	if (!context) error(503);
	return context;
}

async function runAnafCheck<T>(
	{ config, userId }: ReturnType<typeof requireAnafContext>,
	check: (accessToken: string) => Promise<T>
) {
	const accessToken = await getAccessToken(env.DB, userId, config);
	if (!accessToken)
		return fail(409, { anafResult: { kind: 'error', reason: 'token_rejected' } as const });
	try {
		return await check(accessToken);
	} catch (error) {
		if (!(error instanceof AnafApiError)) throw error;
		const status = {
			forbidden: 403,
			rate_limit: 429,
			response: 502,
			token_rejected: 409,
			unavailable: 503
		}[error.reason];
		return fail(status, { anafResult: { kind: 'error', reason: error.reason } as const });
	}
}
