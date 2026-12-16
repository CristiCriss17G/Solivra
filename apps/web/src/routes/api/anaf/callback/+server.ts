import { resolve } from '$app/paths';
import { env, waitUntil } from 'cloudflare:workers';

import { AnafApiError, exchangeCode } from '#lib/server/anaf/client.js';
import { getAnafContext } from '#lib/server/anaf/config.js';
import { registerEntity } from '#lib/server/anaf/entities.js';
import { consumeAuthorization, saveConnection } from '#lib/server/anaf/storage.js';
import { startEntitySync } from '#lib/server/anaf/sync.js';
import { getDb } from '#lib/server/db/index.js';

import type { RequestHandler } from './$types';

export async function GET({ locals, url }: Parameters<RequestHandler>[0]) {
	const context = getAnafContext(locals);
	const [state, ...duplicateStates] = url.searchParams.getAll('state');
	if (!context || !state || duplicateStates.length) return finish('/account', 'invalid');

	const { config, sessionId, userId } = context;
	let destination: '/account' | '/entities' = '/account';
	try {
		const authorization = await consumeAuthorization(
			getDb(env.DB),
			sessionId,
			config.clientId,
			state
		);
		if (!authorization) return finish(destination, 'invalid');
		const entity = authorization.entity;
		if (entity) destination = '/entities';
		if (entity && entity.environment !== config.environment) return finish(destination, 'failed');
		if (url.searchParams.get('error') === 'access_denied') return finish(destination, 'cancelled');
		const [code, ...duplicateCodes] = url.searchParams.getAll('code');
		if (url.searchParams.has('error') || !code || duplicateCodes.length || code.length > 4096) {
			return finish(destination, 'failed');
		}
		const connection = await exchangeCode(config, code);
		await saveConnection(getDb(env.DB), userId, config, connection);
		if (!entity) return finish(destination, 'connected');
		const id = await registerEntity(env.DB, locals.user, entity, config);
		if (!id) return finish(destination, 'already_exists');
		const sync = await startEntitySync(getDb(env.DB), env.FILES, id, config);
		if (sync.status === 'started') waitUntil(sync.completion);
		return finish(destination, 'added');
	} catch (error) {
		if (destination === '/entities' && error instanceof AnafApiError)
			return finish(destination, error.reason);
		return finish(destination, 'failed');
	}
}

function finish(destination: '/account' | '/entities', status: string) {
	return new Response(null, {
		headers: {
			'cache-control': 'private, no-store',
			location: `${resolve(destination)}?${new URLSearchParams({ anaf: status })}`,
			'referrer-policy': 'no-referrer'
		},
		status: 303
	});
}
