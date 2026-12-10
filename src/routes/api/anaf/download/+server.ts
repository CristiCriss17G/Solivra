import type { z } from 'zod';

import { resolve } from '$app/paths';
import { env } from 'cloudflare:workers';

import {
	AnafApiError,
	type anafDownloadFailure,
	anafDownloadId,
	downloadMessage
} from '#lib/server/anaf/client.js';
import { getAnafContext } from '#lib/server/anaf/config.js';
import { createAnafRequest } from '#lib/server/anaf/storage.js';
import { getDb } from '#lib/server/db/index.js';

import type { RequestHandler } from './$types';

const privateHeaders = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };

export async function POST({ locals, request }: Parameters<RequestHandler>[0]) {
	const context = getAnafContext(locals);
	if (!context) return backToAccount('relist');

	const form = await request.formData();
	const id = anafDownloadId.safeParse(form.get('id')).data;
	const { config, userId } = context;
	if (!id || form.get('environment') !== config.environment) return backToAccount('relist');

	try {
		const body = await createAnafRequest(
			getDb(env.DB),
			userId,
			config
		)((token) => downloadMessage(token, config.environment, id));
		return new Response(body, {
			headers: {
				...privateHeaders,
				'content-disposition': `attachment; filename="efactura-${config.environment}-${id}.zip"`,
				'content-type': 'application/zip',
				'x-content-type-options': 'nosniff'
			}
		});
	} catch (error) {
		if (!(error instanceof AnafApiError)) throw error;
		return backToAccount(error.reason);
	}
}

function backToAccount(reason: z.infer<typeof anafDownloadFailure>) {
	return new Response(null, {
		headers: { ...privateHeaders, location: `${resolve('/account')}?anafDownload=${reason}` },
		status: 303
	});
}
