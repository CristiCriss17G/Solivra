import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { getSavedArchive } from '#lib/server/anaf/invoice-storage.js';
import { getDb } from '#lib/server/db/index.js';

import type { RequestHandler } from './$types';

const privateHeaders = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };

export async function GET({ locals, params }: Parameters<RequestHandler>[0]) {
	if (!locals.user) return new Response(null, { headers: privateHeaders, status: 401 });
	if (!z.uuidv7().safeParse(params.id).success)
		return new Response(null, { headers: privateHeaders, status: 404 });
	const record = await getSavedArchive(getDb(env.DB), locals.user, params.id);
	if (!record) return new Response(null, { headers: privateHeaders, status: 404 });
	const file = await env.FILES.get(record.archiveKey);
	if (!file) return new Response(null, { headers: privateHeaders, status: 404 });

	return new Response(file.body, {
		headers: {
			...privateHeaders,
			'content-disposition': `attachment; filename="efactura-${record.environment}-${record.messageId}.zip"`,
			'content-type': 'application/zip',
			'x-content-type-options': 'nosniff'
		}
	});
}
