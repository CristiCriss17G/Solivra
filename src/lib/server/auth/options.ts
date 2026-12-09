import type { BetterAuthOptions } from 'better-auth/minimal';

import { passkey } from '@better-auth/passkey';
import { APIError } from 'better-auth/api';
import { admin, magicLink } from 'better-auth/plugins';
import { defaultAc, userAc } from 'better-auth/plugins/admin/access';

import { authCookiePrefix } from '#lib/auth/constants.js';

import { createOAuthPlugins } from './oauth.js';

type MagicLinkSender = Parameters<typeof magicLink>[0]['sendMagicLink'];
const roles = { admin: defaultAc.newRole({ user: ['list'] }), user: userAc };

export function createAuthOptions(
	origin: string,
	secret: string,
	sendMagicLink: MagicLinkSender,
	schemaOnly = false
) {
	return {
		account: {
			accountLinking: {
				enabled: true,
				trustedProviders: ['google'],
				updateUserInfoOnLink: true
			},
			encryptOAuthTokens: true
		},
		advanced: {
			cookiePrefix: authCookiePrefix,
			database: {
				joins: true
			},
			ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] }
		},
		appName: 'Solivra',
		baseURL: origin,
		disabledPaths: [
			'/change-password',
			'/request-password-reset',
			'/reset-password',
			'/sign-in/email',
			'/sign-up/email',
			'/token',
			'/verify-password'
		],
		emailAndPassword: { enabled: false },
		plugins: [
			...createOAuthPlugins(origin, schemaOnly),
			admin({ roles }),
			magicLink({ expiresIn: 600, sendMagicLink, storeToken: 'hashed' }),
			passkey({
				authentication: {
					afterVerification: async ({ verification }) => {
						if (!verification.authenticationInfo.userVerified) {
							throw new APIError('FORBIDDEN', { message: 'Device verification is required.' });
						}
					}
				},
				authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
				origin,
				registration: {
					afterVerification: async ({ verification }) => {
						if (!verification.registrationInfo?.userVerified) {
							throw new APIError('FORBIDDEN', { message: 'Device verification is required.' });
						}
					},
					requireSession: true
				},
				rpID: new URL(origin).hostname,
				rpName: 'Solivra'
			})
		],
		rateLimit: { enabled: true, storage: 'database' },
		secret,
		session: {
			cookieCache: {
				enabled: true,
				maxAge: 5 * 60 // Cache duration in seconds
			}
		},
		user: { additionalFields: { approvedAt: { input: false, required: false, type: 'date' } } }
	} satisfies BetterAuthOptions;
}
