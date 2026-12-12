import { error, fail } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { z } from 'zod';

import { normalizeEntityCif } from '#lib/server/anaf/client.js';
import { listEntityOptions } from '#lib/server/anaf/entities.js';
import { purgeDiscardedArchives } from '#lib/server/anaf/invoice-disposal.js';
import { decideInvoices } from '#lib/server/anaf/invoice-review.js';
import { listImportedInvoices } from '#lib/server/anaf/invoice-storage.js';
import { getDb } from '#lib/server/db/index.js';

import type { Actions, PageServerLoad } from './$types';

const directionFilter = z.enum(['received', 'sent']);
const environmentFilter = z.enum(['prod', 'test']);
const invoiceStatus = z.enum(['existing', 'expired', 'imported', 'rejected']);

export async function load({ locals, url }: Parameters<PageServerLoad>[0]) {
	if (!locals.user) error(401);
	const input = url.searchParams.get('cif')?.trim() || '';
	const cif = normalizeEntityCif(input);
	const direction = directionFilter.safeParse(url.searchParams.get('direction')).data;
	const environment = environmentFilter.safeParse(url.searchParams.get('environment')).data;
	const view = url.searchParams.get('view') === 'archive' ? 'archive' : 'review';
	const month =
		view === 'archive'
			? z
					.string()
					.regex(/^(0[1-9]|1[0-2])$/)
					.safeParse(url.searchParams.get('month')).data
			: undefined;
	const year =
		view === 'archive'
			? z
					.string()
					.regex(/^[1-9]\d{3}$/)
					.safeParse(url.searchParams.get('year')).data
			: undefined;
	const entities = await listEntityOptions(env.DB, locals.user);
	const requestedEntity = url.searchParams.get('entity');
	const entityId = entities.find((entity) => entity.id === requestedEntity)?.id;
	const matching = entities.filter(
		(entity) => entity.cif === cif && (!environment || entity.environment === environment)
	);
	const invalidFilter = Boolean(requestedEntity ? !entityId : input && !cif);
	return {
		direction,
		entities,
		entityId: entityId ?? (matching.length === 1 ? matching[0]?.id : undefined),
		invalidFilter,
		invoices: invalidFilter
			? []
			: await listImportedInvoices(getDb(env.DB), locals.user, {
					cif: entityId ? undefined : cif,
					direction,
					entityId,
					environment: entityId ? undefined : environment,
					month,
					view,
					year
				}),
		month,
		status: invoiceStatus.safeParse(url.searchParams.get('status')).data,
		view,
		year
	};
}

export const actions = {
	review: async ({ locals, request }) => {
		if (!locals.user) error(401);
		const form = await request.formData();
		const decision = z.enum(['accepted', 'rejected']).safeParse(form.get('decision')).data;
		const ids = z
			.array(z.uuidv7())
			.min(1)
			.safeParse([...new Set(form.getAll('id'))]).data;
		if (!decision || !ids) return fail(400, { invalidSelection: true });
		const changed = await decideInvoices(env.DB, locals.user, ids, decision);
		if (changed === undefined) error(403);
		if (decision === 'rejected' && changed) {
			waitUntil(
				purgeDiscardedArchives(getDb(env.DB), env.FILES, ids).catch(() => {
					console.warn('Invoice archive cleanup will retry');
				})
			);
		}
		return { changed, decision, skipped: ids.length - changed };
	}
} satisfies Actions;
