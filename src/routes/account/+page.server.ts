import { PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';
import { error, fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { signedOAuthQuery } from '#lib/auth/oauth.js';
import {
	AnafApiError,
	anafDownloadFailure,
	anafDownloadId,
	anafListDays,
	createAuthorizeUrl,
	listMessages,
	normalizeCif,
	testConnection
} from '#lib/server/anaf/client.js';
import { getAnafConfig, getAnafContext } from '#lib/server/anaf/config.js';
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
import {
	addWatchedCif,
	AnafWatchError,
	listWatchedCifs,
	removeWatchedCif,
	syncWatchedCif
} from '#lib/server/anaf/sync.js';
import { isAdmin } from '#lib/server/auth/access.js';

import type { Actions, PageServerLoad } from './$types';

const callbackStatus = z.enum(['connected', 'cancelled', 'failed', 'invalid']);
const batchSelection = z.array(anafDownloadId).min(1).max(invoiceBatchLimit);
const watchId = z.uuid();

export async function load({ locals, setHeaders, url }: Parameters<PageServerLoad>[0]) {
	setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });

	const { auth, user } = locals;
	const config = user && isAdmin(user) ? getAnafConfig() : undefined;
	const status =
		config && user ? await getConnectionStatus(env.DB, user.id, config) : ('unconfigured' as const);
	return {
		anaf: {
			batchLimit: invoiceBatchLimit,
			callback: callbackStatus.safeParse(url.searchParams.get('anaf')).data,
			days: anafListDays,
			downloadError: anafDownloadFailure.safeParse(url.searchParams.get('anafDownload')).data,
			environment: config?.environment,
			status
		},
		google: Boolean(auth.options.socialProviders?.google),
		linkError: url.searchParams.has('error'),
		oauthQuery: auth ? signedOAuthQuery(url.searchParams) : undefined,
		siteKey: PUBLIC_TURNSTILE_SITE_KEY,
		user: user ? { email: user.email } : null,
		watches:
			config && user
				? await listWatchedCifs(env.DB, { environment: config.environment, userId: user.id })
				: []
	};
}

export const actions = {
	connectAnaf: async ({ locals }) => {
		const { config, sessionId } = requireAnafContext(locals);
		const state = await beginAuthorization(env.DB, sessionId, config.clientId);
		redirect(303, createAuthorizeUrl(config, state), { external: ['https://logincert.anaf.ro'] });
	},
	importAnafBatch: async ({ locals, request }) => {
		const context = requireAnafContext(locals);
		const form = await request.formData();
		const { environment } = context.config;
		const cif = normalizeCif(form.get('cif'));
		if (!cif) return fail(400, { anafResult: { kind: 'error', reason: 'invalid_cif' } as const });
		if (form.get('environment') !== environment)
			return fail(409, { anafResult: { kind: 'error', reason: 'relist' } as const });
		const selection = batchSelection.safeParse([...new Set(form.getAll('ids'))]);
		if (!selection.success)
			return fail(400, { anafResult: { kind: 'error', reason: 'invalid_batch' } as const });
		return runAnafCheck(context, async (anaf) => {
			const messages = await anaf((token) => listMessages(token, environment, cif));
			const batch = await importInvoiceBatch(
				env.DB,
				env.FILES,
				{ cif, environment, userId: context.userId },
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
		const cif = normalizeCif((await request.formData()).get('cif'));
		if (!cif) return fail(400, { anafResult: { kind: 'error', reason: 'invalid_cif' } as const });

		const { environment } = context.config;
		return runAnafCheck(context, async (anaf) => {
			const messages = await anaf((token) => listMessages(token, environment, cif));
			return {
				anafResult: {
					batch: [],
					cif,
					environment,
					kind: 'messages',
					messages: await listImportableMessages(
						env.DB,
						{ cif, environment, userId: context.userId },
						messages
					)
				} as const
			};
		});
	},
	syncAnafCif: async ({ locals, request }) => {
		const { config, userId } = requireAnafContext(locals);
		const form = await request.formData();
		if (form.get('environment') !== config.environment) return watchEnvironmentChanged();
		const id = watchId.safeParse(form.get('id')).data;
		if (!id) return fail(404, { watchResult: { kind: 'error', reason: 'sync_missing' } as const });
		return runWatchAction(async () => {
			const sync = await syncWatchedCif(
				env.DB,
				env.FILES,
				{ environment: config.environment, userId },
				id,
				createAnafRequest(env.DB, userId, config)
			);
			return { watchResult: { kind: 'synchronized', ...sync } as const };
		});
	},
	testAnaf: ({ locals }) =>
		runAnafCheck(requireAnafContext(locals), async (anaf) => {
			await anaf(testConnection);
			return { anafResult: { kind: 'reachable' } as const };
		}),
	unwatchAnafCif: async ({ locals, request }) => {
		const { config, userId } = requireAnafContext(locals);
		const form = await request.formData();
		if (form.get('environment') !== config.environment) return watchEnvironmentChanged();
		const id = watchId.safeParse(form.get('id')).data;
		if (!id) return fail(404, { watchResult: { kind: 'error', reason: 'sync_missing' } as const });
		return runWatchAction(async () => {
			await removeWatchedCif(env.DB, { environment: config.environment, userId }, id);
			return { watchResult: { kind: 'removed' } as const };
		});
	},
	watchAnafCif: async ({ locals, request }) => {
		const { config, userId } = requireAnafContext(locals);
		const form = await request.formData();
		if (form.get('environment') !== config.environment) return watchEnvironmentChanged();
		const cif = normalizeCif(form.get('cif'));
		if (!cif) return fail(400, { watchResult: { kind: 'error', reason: 'invalid_cif' } as const });
		return runWatchAction(async () => {
			const created = await addWatchedCif(
				env.DB,
				{ cif, environment: config.environment, userId },
				createAnafRequest(env.DB, userId, config)
			);
			return { watchResult: { cif, created, kind: 'watched' } as const };
		});
	}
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
		return await check(createAnafRequest(env.DB, userId, config));
	} catch (error) {
		if (!(error instanceof AnafApiError)) throw error;
		return fail(error.status, { anafResult: { kind: 'error', reason: error.reason } as const });
	}
}

async function runWatchAction<T>(execute: () => Promise<T>) {
	try {
		return await execute();
	} catch (error) {
		if (error instanceof AnafApiError)
			return fail(error.status, { watchResult: { kind: 'error', reason: error.reason } as const });
		if (error instanceof AnafWatchError) {
			return fail(error.reason === 'sync_busy' ? 409 : 404, {
				watchResult: { kind: 'error', reason: error.reason } as const
			});
		}
		throw error;
	}
}

function watchEnvironmentChanged() {
	return fail(409, { watchResult: { kind: 'error', reason: 'sync_environment' } as const });
}
