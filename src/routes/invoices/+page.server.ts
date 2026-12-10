import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { normalizeEntityCif } from '#lib/server/anaf/client.js';
import { listEntityOptions } from '#lib/server/anaf/entities.js';
import { listImportedInvoices } from '#lib/server/anaf/invoice-storage.js';
import { getDb } from '#lib/server/db/index.js';

import type { PageServerLoad } from './$types';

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
					view
				}),
		status: invoiceStatus.safeParse(url.searchParams.get('status')).data,
		view
	};
}
