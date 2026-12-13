import type { Handle } from '@sveltejs/kit/hooks';

import { building } from '$app/env';
import { INITIAL_ADMIN_EMAIL } from '$app/env/private';
import { resolve as resolvePath } from '$app/paths';
import { sequence } from '@sveltejs/kit/hooks';
import { getSessionCookie } from 'better-auth/cookies';
import { env } from 'cloudflare:workers';

import { authCookiePrefix } from '#lib/auth/constants.js';
import { getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { initializeAdmin, isApproved } from '#lib/server/auth/access.js';
import { getRuntimeAuth } from '#lib/server/auth/index.js';
import { approveInvitedAccount } from '#lib/server/auth/invitations.js';
import { rejectCrossOriginForm, withoutMachineCookies } from '#lib/server/auth/oauth-protocol.js';
import logger from '#lib/server/observability/logger.js';

async function handleBetterAuth({ event, resolve }: Parameters<Handle>[0]) {
	if (building) return resolve(event);

	const auth = await getRuntimeAuth();
	event.locals.auth = auth;
	const routeId = event.route.id;
	if (routeId === '/api/auth/[...auth]') {
		return resolve({ ...event, request: withoutMachineCookies(event.request) });
	}
	if (
		routeId === '/mcp' ||
		routeId === '/.well-known/[...metadata]' ||
		routeId?.startsWith('/api/v1/')
	)
		return resolve(event);

	// Better Auth endpoints manage their own sessions. Anonymous page requests skip the lookup.
	if (getSessionCookie(event.request, { cookiePrefix: authCookiePrefix })) {
		const session = await auth.api.getSession({
			headers: event.request.headers,
			query: { disableCookieCache: true }
		});
		if (session) {
			event.locals.session = session.session;
			const account = await initializeAdmin(env.DB, session.user, INITIAL_ADMIN_EMAIL);
			event.locals.user = await approveInvitedAccount(env.DB, account);
		}
	}

	const user = event.locals.user;
	const allowGuestOAuth = !user && routeId?.startsWith('/oauth/');
	if (routeId && routeId !== '/account' && !allowGuestOAuth && !isApproved(user)) {
		const headers = { 'cache-control': 'private, no-store' };
		if (routeId.startsWith('/api/'))
			return new Response(null, { headers, status: user ? 403 : 401 });
		return new Response(null, {
			headers: { ...headers, location: resolvePath('/account') },
			status: 303
		});
	}
	const response = await resolve(event);
	if (routeId !== '/integrations') return response;
	const headers = new Headers(response.headers);
	headers.set('cache-control', 'private, no-store');
	headers.set('referrer-policy', 'no-referrer');
	return new Response(response.body, { headers, status: response.status });
}

function handleFormCsrf({ event, resolve }: Parameters<Handle>[0]) {
	return rejectCrossOriginForm(event.request) ?? resolve(event);
}

async function handleLogging({ event, resolve }: Parameters<Handle>[0]) {
	if (building) return resolve(event);

	const started = performance.now();
	let response: Response | undefined;
	try {
		response = await resolve(event);
		return response;
	} finally {
		const status = response?.status ?? 500;
		logger[status >= 500 ? 'error' : 'info'](
			{
				durationMs: Math.round(performance.now() - started),
				method: event.request.method,
				route: event.route.id,
				status
			},
			response ? 'Request completed' : 'Request failed'
		);
	}
}

function handleParaglide({ event, resolve }: Parameters<Handle>[0]) {
	return paraglideMiddleware(event.request, ({ locale, request }) =>
		resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
			}
		)
	);
}

export const handle = sequence(handleLogging, handleFormCsrf, handleParaglide, handleBetterAuth);
