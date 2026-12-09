import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { normalizeEntityCif } from '#lib/server/anaf/client.js';
import { listImportedInvoices } from '#lib/server/anaf/invoice-storage.js';

import type { PageServerLoad } from './$types';

const directionFilter = z.enum(['received', 'sent']);
const environmentFilter = z.enum(['prod', 'test']);
const importStatus = z.enum(['existing', 'imported']);

export async function load({ locals, url }: Parameters<PageServerLoad>[0]) {
	if (!locals.user) error(401);
	const input = url.searchParams.get('cif')?.trim() || '';
	const cif = normalizeEntityCif(input);
	const direction = directionFilter.safeParse(url.searchParams.get('direction')).data;
	const environment = environmentFilter.safeParse(url.searchParams.get('environment')).data;
	const invalidCif = Boolean(input && !cif);
	return {
		cif: cif ?? input,
		direction,
		environment,
		invalidCif,
		invoices: invalidCif
			? []
			: await listImportedInvoices(env.DB, locals.user, { cif, direction, environment }),
		status: importStatus.safeParse(url.searchParams.get('status')).data
	};
}
