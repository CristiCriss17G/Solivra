import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import {
	collectInvoiceArchive,
	InvoiceArchiveError,
	parseInvoiceArchive
} from '#lib/server/anaf/invoice-archive.js';
import {
	getImportedInvoice,
	getInvoiceItems,
	getSavedArchive,
	saveInvoiceItems
} from '#lib/server/anaf/invoice-storage.js';

import type { Actions, PageServerLoad } from './$types';

const invoiceId = z.uuid();

export async function load({ locals, params }: Parameters<PageServerLoad>[0]) {
	if (!locals.user) error(401);
	if (!invoiceId.safeParse(params.id).success) error(404);
	const invoice = await getImportedInvoice(env.DB, locals.user.id, params.id);
	if (!invoice) error(404);
	return {
		invoice,
		items: invoice.itemCount === null ? [] : await getInvoiceItems(env.DB, invoice.id)
	};
}

export const actions = {
	importItems: async ({ locals, params }) => {
		if (!locals.user) error(401);
		if (!invoiceId.safeParse(params.id).success) error(404);
		const record = await getSavedArchive(env.DB, locals.user.id, params.id);
		if (!record) error(404);
		if (record.itemCount !== null) return { imported: true };
		try {
			const archive = await env.FILES.get(record.archiveKey);
			if (!archive) return fail(404, { reason: 'archive_missing' } as const);
			const { document } = parseInvoiceArchive(await collectInvoiceArchive(archive.body));
			await saveInvoiceItems(env.DB, locals.user.id, params.id, document.items);
			return { imported: true };
		} catch (error) {
			if (error instanceof InvoiceArchiveError) return fail(422, { reason: error.reason });
			return fail(503, { reason: 'import_storage' } as const);
		}
	}
} satisfies Actions;
