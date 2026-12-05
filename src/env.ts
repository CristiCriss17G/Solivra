import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

const optionalString = z.string().trim().min(1).optional();
const optionalOrigin = z
	.url({ protocol: /^https?$/ })
	.refine((value) => {
		const url = new URL(value);
		return url.origin === value && (url.protocol === 'https:' || url.hostname === 'localhost');
	}, 'Use an HTTPS origin or http://localhost with no trailing slash.')
	.optional();

export const variables = defineEnvVars({
	ANAF_CLIENT_ID: { schema: optionalString },
	ANAF_CLIENT_SECRET: { schema: optionalString },
	ANAF_REDIRECT_URI: { schema: z.url({ protocol: /^https$/ }).optional() },
	ANAF_TOKEN_ENCRYPTION_KEY: { schema: z.base64url().length(43).optional() },
	AUTH_ENABLED: {
		description: 'Enable the passwordless auth routes after preparing D1 and the email sender.',
		schema: z.stringbool({ falsy: ['false'], truthy: ['true'] }).default(false)
	},
	BETTER_AUTH_SECRET: {
		description: 'High-entropy signing secret of at least 32 characters. Required with auth.',
		schema: z.string().min(32).optional()
	},
	EMAIL_FROM_ADDRESS: {
		description: 'Sender on a verified Cloudflare Email Sending domain. Required with auth.',
		schema: z.email().optional()
	},
	GOOGLE_CLIENT_ID: { schema: optionalString },
	GOOGLE_CLIENT_SECRET: { schema: optionalString },
	ORIGIN: {
		description: 'Canonical app origin. Required with auth and used by OAuth and passkeys.',
		schema: optionalOrigin
	},
	PUBLIC_LOG_LEVEL: {
		description: 'Minimum Pino log level.',
		public: true,
		schema: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info')
	},
	PUBLIC_LOG_PRETTY: {
		description: 'Pretty-print logs in the Vite development server.',
		public: true,
		schema: z.stringbool({ falsy: ['false'], truthy: ['true'] }).default(false)
	},
	PUBLIC_TURNSTILE_SITE_KEY: {
		description: 'Public widget key. Set together with TURNSTILE_SECRET.',
		public: true,
		schema: optionalString
	},
	PUBLIC_VAPID_KEY: {
		description: 'Public VAPID key used when subscribing a browser to Web Push.',
		public: true,
		schema: z.base64url().length(87).optional()
	},
	TURNSTILE_SECRET: { schema: optionalString },
	VAPID_PRIVATE_KEY: { schema: z.base64url().length(43).optional() },
	VAPID_SUBJECT: {
		description: 'Web Push contact URI, usually a mailto address.',
		schema: z.url({ protocol: /^(mailto|https)$/ }).optional()
	}
});
