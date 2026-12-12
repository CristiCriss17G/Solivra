import { error, fail, redirect } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { z } from 'zod';

import {
	AnafApiError,
	createAuthorizeUrl,
	lookupTaxpayer,
	normalizeEntityCif
} from '#lib/server/anaf/client.js';
import { getAnafConfig, getAnafContext } from '#lib/server/anaf/config.js';
import { findEntityId, listEntities, registerEntity } from '#lib/server/anaf/entities.js';
import { beginEntityDeletion, purgeEntity } from '#lib/server/anaf/entity-deletion.js';
import { beginAuthorization } from '#lib/server/anaf/storage.js';
import { startEntitySync } from '#lib/server/anaf/sync.js';
import { isAdmin } from '#lib/server/auth/access.js';
import { getDb } from '#lib/server/db/index.js';

import type { Actions, PageServerLoad } from './$types';

const callbackStatus = z.enum([
	'added',
	'already_exists',
	'cancelled',
	'failed',
	'forbidden',
	'rate_limit',
	'response',
	'token_rejected',
	'unavailable'
]);

export async function load({ locals, url }: Parameters<PageServerLoad>[0]) {
	return {
		callback: callbackStatus.safeParse(url.searchParams.get('anaf')).data,
		entities: await listEntities(env.DB, locals.user),
		environment: getAnafConfig()?.environment
	};
}

export const actions = {
	add: async ({ locals, request }) => {
		const { config, sessionId } = requireAdminConnection(locals);
		const cif = normalizeEntityCif((await request.formData()).get('cif'));
		if (!cif) return fail(400, { issue: 'invalid_cif' } as const);
		const { environment } = config;
		const key = { cif, environment };
		if (await findEntityId(env.DB, key)) return fail(409, { issue: 'already_exists' } as const);
		try {
			const details = await lookupTaxpayer(cif);
			if (!details) return fail(404, { issue: 'not_found' } as const);
			const entity = { ...key, ...details };
			let id;
			try {
				id = await registerEntity(env.DB, locals.user, entity, config);
			} catch (error) {
				if (!(error instanceof AnafApiError) || error.reason !== 'token_rejected') throw error;
				const state = await beginAuthorization(getDb(env.DB), sessionId, config.clientId, entity);
				redirect(303, createAuthorizeUrl(config, state), {
					external: ['https://logincert.anaf.ro']
				});
			}
			if (!id) return fail(409, { issue: 'already_exists' } as const);
			const sync = await startEntitySync(getDb(env.DB), env.FILES, id, config);
			if (sync.status === 'started') waitUntil(sync.completion);
			return { status: 'added' } as const;
		} catch (error) {
			if (error instanceof AnafApiError) return fail(error.status, { issue: error.reason });
			throw error;
		}
	},
	remove: async ({ locals, request }) => {
		if (!isAdmin(locals.user)) error(403);
		const id = z.uuidv7().safeParse((await request.formData()).get('id')).data;
		if (!id) return fail(404, { issue: 'missing' } as const);
		const db = getDb(env.DB);
		const status = await beginEntityDeletion(db, locals.user, id);
		if (status === 'forbidden') error(403);
		if (status !== 'started') return fail(status === 'missing' ? 404 : 409, { issue: status });
		waitUntil(
			purgeEntity(db, env.FILES, id).catch(() => console.warn('Entity deletion will retry'))
		);
		return { status: 'deleting' } as const;
	},
	sync: async ({ locals, request }) => {
		const { config } = requireAdminConnection(locals);
		const id = z.uuidv7().safeParse((await request.formData()).get('id')).data;
		if (!id) return fail(404, { issue: 'missing' } as const);
		const result = await startEntitySync(getDb(env.DB), env.FILES, id, config);
		if (result.status !== 'started')
			return fail(result.status === 'missing' ? 404 : 409, { issue: result.status });
		waitUntil(result.completion);
		return { status: 'started' } as const;
	}
} satisfies Actions;

function requireAdminConnection(locals: App.Locals) {
	if (!isAdmin(locals.user)) error(403);
	const context = getAnafContext(locals);
	if (!context) error(503);
	return context;
}
