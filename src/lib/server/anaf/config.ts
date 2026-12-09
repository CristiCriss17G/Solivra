import {
	ANAF_CLIENT_ID,
	ANAF_CLIENT_SECRET,
	ANAF_ENV,
	ANAF_REDIRECT_URI,
	ANAF_TOKEN_ENCRYPTION_KEY,
	ORIGIN
} from '$app/env/private';

import { isAdmin } from '#lib/server/auth/access.js';

export function getAnafConfig() {
	if (
		!ANAF_CLIENT_ID ||
		!ANAF_CLIENT_SECRET ||
		!ANAF_REDIRECT_URI ||
		!ANAF_TOKEN_ENCRYPTION_KEY ||
		!ORIGIN
	)
		return;
	if (ANAF_REDIRECT_URI !== `${ORIGIN}/api/anaf/callback`) return;
	return {
		clientId: ANAF_CLIENT_ID,
		clientSecret: ANAF_CLIENT_SECRET,
		encryptionKey: ANAF_TOKEN_ENCRYPTION_KEY,
		environment: ANAF_ENV,
		redirectUri: ANAF_REDIRECT_URI
	};
}

export function getAnafContext({ session, user }: App.Locals) {
	const config = getAnafConfig();
	if (!session || !user || !isAdmin(user) || !config) return;
	return { config, sessionId: session.id, userId: user.id };
}
