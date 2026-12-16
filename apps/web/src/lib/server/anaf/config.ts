import {
	ANAF_CLIENT_ID,
	ANAF_CLIENT_SECRET,
	ANAF_ENV,
	ANAF_REDIRECT_URI,
	ANAF_TOKEN_ENCRYPTION_KEY,
	ORIGIN
} from '$app/env/private';

import { isAdmin } from '#lib/server/auth/access.js';

import { readAnafSyncConfig } from './sync-config.js';

export function getAnafConfig() {
	if (!ORIGIN || ANAF_REDIRECT_URI !== `${ORIGIN}/api/anaf/callback`) return;
	const config = readAnafSyncConfig({
		ANAF_CLIENT_ID,
		ANAF_CLIENT_SECRET,
		ANAF_ENV,
		ANAF_TOKEN_ENCRYPTION_KEY
	});
	if (config) return { ...config, redirectUri: ANAF_REDIRECT_URI };
}

export function getAnafContext({ session, user }: App.Locals) {
	const config = getAnafConfig();
	if (!session || !user || !isAdmin(user) || !config) return;
	return { config, sessionId: session.id, userId: user.id };
}
