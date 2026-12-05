import { env } from 'cloudflare:workers';

import { exchangeCode } from '#lib/server/anaf/client.js';
import { getAnafContext } from '#lib/server/anaf/config.js';
import { consumeAuthorization, saveConnection } from '#lib/server/anaf/storage.js';

import type { RequestHandler } from './$types';

export async function GET({ locals, url }: Parameters<RequestHandler>[0]) {
	const context = getAnafContext(locals);
	const [state, ...duplicateStates] = url.searchParams.getAll('state');
	if (!context || !state || duplicateStates.length) return backToAccount('invalid');

	const { config, sessionId, userId } = context;
	try {
		if (!(await consumeAuthorization(env.DB, sessionId, config.clientId, state))) {
			return backToAccount('invalid');
		}
		if (url.searchParams.get('error') === 'access_denied') return backToAccount('cancelled');
		const [code, ...duplicateCodes] = url.searchParams.getAll('code');
		if (url.searchParams.has('error') || !code || duplicateCodes.length || code.length > 4096) {
			return backToAccount('failed');
		}
		const connection = await exchangeCode(config, code);
		await saveConnection(env.DB, userId, config, connection);
		return backToAccount('connected');
	} catch {
		return backToAccount('failed');
	}
}

function backToAccount(status: 'cancelled' | 'connected' | 'failed' | 'invalid') {
	return new Response(null, {
		headers: {
			'cache-control': 'private, no-store',
			location: `/account?anaf=${status}`,
			'referrer-policy': 'no-referrer'
		},
		status: 303
	});
}
