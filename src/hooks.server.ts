import type { Handle } from '@sveltejs/kit/hooks';

import { building } from '$app/env';
import { sequence } from '@sveltejs/kit/hooks';
import { getSessionCookie } from 'better-auth/cookies';
import { svelteKitHandler } from 'better-auth/svelte-kit';

import { authCookiePrefix } from '#lib/auth/constants.js';
import { getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { getRuntimeAuth } from '#lib/server/auth/index.js';
import logger from '#lib/server/observability/logger.js';

async function handleBetterAuth({ event, resolve }: Parameters<Handle>[0]) {
	if (building) return resolve(event);

	const isAuthEndpoint = event.route.id === '/api/auth/[...auth]';
	if (isAuthEndpoint && event.params.auth?.startsWith('reset-password/')) {
		return new Response(null, { status: 404 });
	}

	const auth = getRuntimeAuth();
	if (!auth) return resolve(event);

	event.locals.auth = auth;
	// Better Auth endpoints manage their own sessions. Anonymous page requests skip the lookup.
	if (!isAuthEndpoint && getSessionCookie(event.request, { cookiePrefix: authCookiePrefix })) {
		const session = await auth.api.getSession({
			headers: event.request.headers,
			query: { disableCookieCache: true }
		});
		if (session) {
			event.locals.session = session.session;
			event.locals.user = session.user;
		}
	}

	return svelteKitHandler({ auth, building, event, resolve });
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

export const handle = sequence(handleLogging, handleParaglide, handleBetterAuth);
