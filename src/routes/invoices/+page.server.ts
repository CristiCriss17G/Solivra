import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { normalizeCif } from '#lib/server/anaf/client.js';
import { listImportedInvoices } from '#lib/server/anaf/invoice-storage.js';

import type { PageServerLoad } from './$types';

const directionFilter = z.enum(['received', 'sent']);
const importStatus = z.enum(['existing', 'imported']);

export async function load({ locals, url }: Parameters<PageServerLoad>[0]) {
	if (!locals.user) error(401);
	const input = url.searchParams.get('cif')?.trim() || '';
	const cif = normalizeCif(input);
	const direction = directionFilter.safeParse(url.searchParams.get('direction')).data;
	const invalidCif = Boolean(input && !cif);
	return {
		cif: cif ?? input,
		direction,
		invalidCif,
		invoices: invalidCif
			? []
			: await listImportedInvoices(env.DB, locals.user.id, { cif, direction }),
		status: importStatus.safeParse(url.searchParams.get('status')).data
	};
}
