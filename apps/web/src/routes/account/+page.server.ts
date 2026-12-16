import { PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';
import { error, fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { signedOAuthQuery } from '#lib/auth/oauth.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import {
	AnafApiError,
	anafDownloadFailure,
	anafDownloadId,
	anafListDays,
	createAuthorizeUrl,
	listMessages,
	normalizeEntityCif,
	testConnection
} from '#lib/server/anaf/client.js';
import { getAnafConfig, getAnafContext } from '#lib/server/anaf/config.js';
import { findEntityId } from '#lib/server/anaf/entities.js';
import {
	importInvoiceBatch,
	invoiceBatchLimit,
	listImportableMessages
} from '#lib/server/anaf/invoice-import.js';
import {
	type AnafRequest,
	beginAuthorization,
	createAnafRequest,
	getConnectionStatus
} from '#lib/server/anaf/storage.js';
import { isAdmin, isApproved } from '#lib/server/auth/access.js';
import { getDb } from '#lib/server/db/index.js';
import { hasInvoiceEmail, setInvoiceEmail } from '#lib/server/email/invoice-notifications.js';
import { getPushConfig } from '#lib/server/push/runtime-config.js';

import type { Actions, PageServerLoad } from './$types';

const callbackStatus = z.enum(['connected', 'cancelled', 'failed', 'invalid']);
const batchSelection = z.array(anafDownloadId).min(1).max(invoiceBatchLimit);

export async function load({ locals, setHeaders, url }: Parameters<PageServerLoad>[0]) {
	// Native form posts need Origin for CSRF checks. Withhold the referrer on redirects to ANAF.
	setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'same-origin' });

	const { auth, user } = locals;
	const config = user && isAdmin(user) ? getAnafConfig() : undefined;
	const status =
		config && user
			? await getConnectionStatus(getDb(env.DB), user.id, config)
			: ('unconfigured' as const);
	return {
		anaf: {
			batchLimit: invoiceBatchLimit,
			callback: callbackStatus.safeParse(url.searchParams.get('anaf')).data,
			days: anafListDays,
			downloadError: anafDownloadFailure.safeParse(url.searchParams.get('anafDownload')).data,
			environment: config?.environment,
			status
		},
		emailNotifications: await hasInvoiceEmail(getDb(env.DB), user),
		google: Boolean(auth.options.socialProviders?.google),
		linkError: url.searchParams.has('error'),
		oauthQuery: auth ? signedOAuthQuery(url.searchParams) : undefined,
		pushKey: isApproved(user) ? getPushConfig()?.publicKey : undefined,
		siteKey: PUBLIC_TURNSTILE_SITE_KEY,
		user: user ? { email: user.email } : null
	};
}

export const actions = {
	connectAnaf: async ({ locals }) => {
		const { config, sessionId } = requireAnafContext(locals);
		const state = await beginAuthorization(getDb(env.DB), sessionId, config.clientId);
		redirect(303, createAuthorizeUrl(config, state), { external: ['https://logincert.anaf.ro'] });
	},
	emailNotifications: async ({ locals, request }) => {
		if (!isApproved(locals.user)) error(403);
		const enabled = z.enum(['on', 'off']).safeParse((await request.formData()).get('enabled')).data;
		if (!enabled) return fail(400, { emailNotificationsError: true });
		const saved = await setInvoiceEmail(getDb(env.DB), locals.user, enabled === 'on', getLocale());
		if (!saved) return fail(403, { emailNotificationsError: true });
		return { emailNotificationsSaved: true };
	},
	importAnafBatch: async ({ locals, request }) => {
		const context = requireAnafContext(locals);
		const form = await request.formData();
		const { environment } = context.config;
		const cif = normalizeEntityCif(form.get('cif'));
		if (!cif) return fail(400, { anafResult: { kind: 'error', reason: 'invalid_cif' } as const });
		if (form.get('environment') !== environment)
			return fail(409, { anafResult: { kind: 'error', reason: 'relist' } as const });
		const selection = batchSelection.safeParse([...new Set(form.getAll('ids'))]);
		if (!selection.success)
			return fail(400, { anafResult: { kind: 'error', reason: 'invalid_batch' } as const });
		const entityId = await findEntityId(env.DB, { cif, environment });
		if (!entityId)
			return fail(409, { anafResult: { kind: 'error', reason: 'entity_required' } as const });
		return runAnafCheck(context, async (anaf) => {
			const messages = await anaf((token) => listMessages(token, environment, cif));
			const batch = await importInvoiceBatch(
				getDb(env.DB),
				env.FILES,
				{ cif, entityId, environment, userId: context.userId },
				anaf,
				selection.data,
				messages
			);
			return {
				anafResult: {
					batch: batch.outcomes,
					cif,
					environment,
					kind: 'messages',
					messages: batch.messages
				} as const
			};
		});
	},
	listAnaf: async ({ locals, request }) => {
		const context = requireAnafContext(locals);
		const cif = normalizeEntityCif((await request.formData()).get('cif'));
		if (!cif) return fail(400, { anafResult: { kind: 'error', reason: 'invalid_cif' } as const });

		const { environment } = context.config;
		const entityId = await findEntityId(env.DB, { cif, environment });
		return runAnafCheck(context, async (anaf) => {
			const messages = await anaf((token) => listMessages(token, environment, cif));
			return {
				anafResult: {
					batch: [],
					cif,
					environment,
					kind: 'messages',
					messages: await listImportableMessages(getDb(env.DB), entityId, messages)
				} as const
			};
		});
	},
	testAnaf: ({ locals }) =>
		runAnafCheck(requireAnafContext(locals), async (anaf) => {
			await anaf(testConnection);
			return { anafResult: { kind: 'reachable' } as const };
		})
} satisfies Actions;

function requireAnafContext(locals: App.Locals) {
	if (!locals.user || !locals.session) error(401);
	if (!isAdmin(locals.user)) error(403);
	const context = getAnafContext(locals);
	if (!context) error(503);
	return context;
}

async function runAnafCheck<T>(
	{ config, userId }: ReturnType<typeof requireAnafContext>,
	check: (request: AnafRequest) => Promise<T>
) {
	try {
		return await check(createAnafRequest(getDb(env.DB), userId, config));
	} catch (error) {
		if (!(error instanceof AnafApiError)) throw error;
		return fail(error.status, { anafResult: { kind: 'error', reason: error.reason } as const });
	}
}
