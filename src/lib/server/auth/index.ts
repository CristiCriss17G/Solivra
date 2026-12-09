import {
	BETTER_AUTH_SECRET,
	EMAIL_FROM_ADDRESS,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
	ORIGIN,
	TURNSTILE_SECRET
} from '$app/env/private';
import { PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';
import { getRequestEvent } from '$app/server';
import { drizzleAdapter } from '@better-auth/drizzle-adapter/relations-v2';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { betterAuth } from 'better-auth/minimal';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { env, waitUntil } from 'cloudflare:workers';

import { magicLinkAction } from '#lib/auth/constants.js';

import { createDb } from '../db/index.js';
import * as schema from '../db/schema.js';
import { sendMagicLink } from '../email/send.js';
import { verifyTurnstile } from '../turnstile.js';
import { createAuthOptions } from './options.js';

type Settings = ReturnType<typeof getAuthSettings>;

export function createAuth({ from, google, origin, secret, turnstileSecret }: Settings) {
	const options = createAuthOptions(origin, secret, ({ email, url }) =>
		sendMagicLink(env.EMAIL, from, email, url)
	);

	return betterAuth({
		...options,
		advanced: {
			...options.advanced,
			backgroundTasks: { handler: (promise) => waitUntil(promise) }
		},
		database: drizzleAdapter(createDb(env.DB, { logQueries: false }), {
			provider: 'sqlite',
			schema
		}),
		hooks: {
			before: createAuthMiddleware(async (ctx) => {
				if (ctx.path !== '/sign-in/magic-link' || !turnstileSecret) return;

				const token = ctx.headers?.get('x-captcha-response') ?? null;
				const verified = await verifyTurnstile(token, {
					action: magicLinkAction,
					hostname: new URL(origin).hostname,
					secret: turnstileSecret
				});
				if (!verified) throw new APIError('FORBIDDEN', { message: 'Verification failed.' });
			})
		},
		onAPIError: { errorURL: '/account?error=auth' },
		plugins: [...options.plugins, sveltekitCookies(getRequestEvent)],
		socialProviders: { google }
	});
}

export function createRuntimeAuth() {
	// Better Auth initializes asynchronously in the current Worker request.
	return createAuth(getAuthSettings());
}

function getAuthSettings() {
	if (!BETTER_AUTH_SECRET || !EMAIL_FROM_ADDRESS || !ORIGIN) {
		throw new Error('Auth requires BETTER_AUTH_SECRET, EMAIL_FROM_ADDRESS and ORIGIN');
	}
	if (Boolean(GOOGLE_CLIENT_ID) !== Boolean(GOOGLE_CLIENT_SECRET)) {
		throw new Error('Set both Google OAuth credentials');
	}
	if (Boolean(PUBLIC_TURNSTILE_SITE_KEY) !== Boolean(TURNSTILE_SECRET)) {
		throw new Error('Set both Turnstile keys');
	}

	const google =
		GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
			? { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET }
			: undefined;
	return {
		from: EMAIL_FROM_ADDRESS,
		google,
		origin: ORIGIN,
		secret: BETTER_AUTH_SECRET,
		turnstileSecret: TURNSTILE_SECRET
	};
}
