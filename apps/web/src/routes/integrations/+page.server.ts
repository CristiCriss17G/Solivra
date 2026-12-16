import { error, fail, isHttpError } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { invoiceApiResource, mcpResource } from '#lib/server/auth/oauth.js';
import { getPrivateDb } from '#lib/server/db/index.js';
import {
	createInvoiceClient,
	disableInvoiceClient,
	listManagedIntegrations,
	saveApiGrants,
	saveMcpGrants
} from '#lib/server/integrations/manage.js';

import type { Actions, PageServerLoad } from './$types';

const clientKey = z.string().min(1).max(2048);
const entityIds = z.array(z.uuidv7());

export async function load({ locals }: Parameters<PageServerLoad>[0]) {
	const origin = locals.auth.options.baseURL;
	const managed = await listManagedIntegrations(authorization(locals), origin);
	return {
		api: invoiceApiResource(origin),
		managed,
		mcp: mcpResource(origin),
		token: new URL('/api/auth/oauth2/token', origin).href
	};
}

export const actions = {
	create: async ({ locals, request }) => {
		const form = await request.formData();
		const name = z.string().trim().min(1).max(80).safeParse(form.get('name')).data;
		const ids = selection(form);
		if (!name || !ids?.length) return fail(400, { issue: 'invalid' } as const);
		try {
			const result = await createInvoiceClient(
				authorization(locals),
				locals.auth,
				request.headers,
				name,
				ids
			);
			if (result.status !== 'created') return feedback(result.status);
			return { credentials: result.credentials, status: 'created' } as const;
		} catch (cause) {
			if (isHttpError(cause)) throw cause;
			return fail(503, { issue: 'create_failed' } as const);
		}
	},
	disable: async ({ locals, request }) => {
		const id = clientKey.safeParse((await request.formData()).get('clientId')).data;
		if (!id) return fail(400, { issue: 'invalid' } as const);
		return feedback(await disableInvoiceClient(authorization(locals), id));
	},
	saveApi: async ({ locals, request }) => {
		const form = await request.formData();
		const id = clientKey.safeParse(form.get('clientId')).data;
		const ids = selection(form);
		if (!id || !ids) return fail(400, { issue: 'invalid' } as const);
		return feedback(await saveApiGrants(authorization(locals), id, ids));
	},
	saveMcp: async ({ locals, request }) => {
		const form = await request.formData();
		const clientId = clientKey.safeParse(form.get('clientId')).data;
		const userId = clientKey.safeParse(form.get('userId')).data;
		const ids = selection(form);
		if (!clientId || !userId || !ids) return fail(400, { issue: 'invalid' } as const);
		return feedback(
			await saveMcpGrants(
				authorization(locals),
				{
					clientId,
					resource: mcpResource(locals.auth.options.baseURL),
					userId
				},
				ids
			)
		);
	}
} satisfies Actions;

function authorization(locals: App.Locals) {
	return { actor: locals.user, db: getPrivateDb(env.DB) };
}

function feedback(result: 'disabled' | 'entities' | 'forbidden' | 'missing' | 'saved') {
	if (result === 'forbidden') error(403);
	if (result === 'missing') return fail(404, { issue: result } as const);
	if (result === 'entities') return fail(409, { issue: result } as const);
	return { status: result } as const;
}

function selection(form: FormData) {
	return entityIds.safeParse([...new Set(form.getAll('entityId'))]).data;
}
