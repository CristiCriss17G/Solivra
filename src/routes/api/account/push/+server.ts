import { dev } from '$app/env';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { getLocale } from '#lib/paraglide/runtime.js';
import { isApproved } from '#lib/server/auth/approval.js';
import { createDatabaseAccessor } from '#lib/server/db/database.js';
import { ownsPushDevice, registerPushDevice, removePushDevice } from '#lib/server/push/devices.js';
import { getPushConfig } from '#lib/server/push/runtime-config.js';
import { browserSubscription, pushEndpoint } from '#lib/server/push/subscription.js';

import type { RequestHandler } from './$types';

const input = z.discriminatedUnion('action', [
	z.object({ action: z.literal('enable'), subscription: browserSubscription }),
	z.object({ action: z.literal('disable'), endpoint: pushEndpoint }),
	z.object({ action: z.literal('status'), endpoint: pushEndpoint })
]);
const headers = { 'cache-control': 'private, no-store' };
const getDb = createDatabaseAccessor({ logger: dev && { logQuery } });

export async function POST({ locals, request, url }: Parameters<RequestHandler>[0]) {
	if (!isApproved(locals.user) || request.headers.get('origin') !== url.origin)
		return new Response(null, { headers, status: 403 });
	if (request.headers.get('content-type')?.split(';', 1)[0] !== 'application/json')
		return new Response(null, { headers, status: 415 });
	const data = input.safeParse(await readSubscriptionRequest(request)).data;
	if (!data) return new Response(null, { headers, status: 400 });

	const db = getDb(env.DB);
	if (data.action === 'status') {
		return Response.json(
			{ active: await ownsPushDevice(db, locals.user, data.endpoint) },
			{ headers }
		);
	}
	if (data.action === 'enable') {
		if (!getPushConfig()) return new Response(null, { headers, status: 503 });
		await registerPushDevice(db, locals.user, data.subscription, getLocale());
	} else {
		await removePushDevice(db, locals.user, data.endpoint);
	}
	return new Response(null, { headers, status: 204 });
}

function logQuery(query: string) {
	// Push endpoints and authentication keys are bound parameters.
	console.log('Query:', query);
}

async function readSubscriptionRequest(request: Request): Promise<unknown> {
	const reader = request.body?.getReader();
	if (!reader) return;
	const decoder = new TextDecoder();
	let bytes = 0;
	let text = '';
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) return JSON.parse(text + decoder.decode());
			bytes += value.byteLength;
			if (bytes > 4096) {
				await reader.cancel();
				return;
			}
			text += decoder.decode(value, { stream: true });
		}
	} catch {
		return;
	} finally {
		reader.releaseLock();
	}
}
