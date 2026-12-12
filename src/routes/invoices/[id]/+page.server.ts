import { resolve } from '$app/paths';
import { error, fail, redirect } from '@sveltejs/kit';
import { env, waitUntil } from 'cloudflare:workers';
import { z } from 'zod';

import {
	collectInvoiceArchive,
	InvoiceArchiveError,
	parseInvoiceArchive
} from '#lib/server/anaf/invoice-archive.js';
import { removeDiscardedArchives } from '#lib/server/anaf/invoice-disposal.js';
import { decideInvoice, getInvoiceDisposition } from '#lib/server/anaf/invoice-review.js';
import {
	getImportedInvoice,
	getSavedArchive,
	saveInvoiceItems
} from '#lib/server/anaf/invoice-storage.js';
import { getDb } from '#lib/server/db/index.js';
import logger from '#lib/server/observability/logger.js';

import type { Actions, PageServerLoad } from './$types';

const invoiceId = z.uuidv7();

export async function load({ locals, params, url }: Parameters<PageServerLoad>[0]) {
	if (!locals.user) error(401);
	if (!invoiceId.safeParse(params.id).success) error(404);
	const detail = await getImportedInvoice(getDb(env.DB), locals.user, params.id);
	if (!detail) {
		const disposition = await getInvoiceDisposition(env.DB, locals.user, params.id);
		if (disposition === 'rejected' || disposition === 'expired') {
			redirect(303, invoiceListUrl(url, disposition));
		}
		error(404);
	}
	const view = detail.invoice.acceptedAt === null ? 'review' : 'archive';
	return {
		...detail,
		filters: invoiceFilters(url).toString(),
		returnUrl: invoiceListUrl(url, view),
		view
	} as const;
}

export const actions = {
	accept: (event) => review(event, 'accepted'),
	importItems: async ({ locals, params }) => {
		if (!locals.user) error(401);
		if (!invoiceId.safeParse(params.id).success) error(404);
		const record = await getSavedArchive(getDb(env.DB), locals.user, params.id);
		if (!record) error(404);
		if (record.itemCount !== null) return { imported: true };
		try {
			const archive = await env.FILES.get(record.archiveKey);
			if (!archive) return fail(404, { reason: 'archive_missing' } as const);
			const { document } = parseInvoiceArchive(await collectInvoiceArchive(archive.body));
			await saveInvoiceItems(getDb(env.DB), locals.user, params.id, document.items);
			return { imported: true };
		} catch (error) {
			if (error instanceof InvoiceArchiveError) return fail(422, { reason: error.reason });
			return fail(503, { reason: 'import_storage' } as const);
		}
	},
	reject: (event) => review(event, 'rejected')
} satisfies Actions;

function invoiceFilters(url: URL) {
	const search = new URLSearchParams();
	const entity = invoiceId.safeParse(url.searchParams.get('entity')).data;
	const direction = z.enum(['received', 'sent']).safeParse(url.searchParams.get('direction')).data;
	const month = url.searchParams.get('month');
	const year = url.searchParams.get('year');
	if (entity) search.set('entity', entity);
	if (direction) search.set('direction', direction);
	if (month && /^(0[1-9]|1[0-2])$/.test(month)) search.set('month', month);
	if (year && /^[1-9]\d{3}$/.test(year)) search.set('year', year);
	return search;
}

function invoiceListUrl(url: URL, result: 'archive' | 'expired' | 'rejected' | 'review') {
	const search = invoiceFilters(url);
	if (result === 'archive') search.set('view', 'archive');
	else {
		search.delete('month');
		search.delete('year');
	}
	if (result === 'rejected' || result === 'expired') search.set('status', result);
	return search.size ? `${resolve('/invoices')}?${search}` : resolve('/invoices');
}

async function review(
	{ locals, params, url }: Parameters<Actions[string]>[0],
	decision: 'accepted' | 'rejected'
) {
	if (!invoiceId.safeParse(params.id).success) error(404);
	const result = await decideInvoice(env.DB, locals.user, params.id, decision);
	if (result === 'forbidden') error(403);
	if (result === 'missing') error(404);
	if (result === 'accepted') return { accepted: true } as const;
	if (result === 'rejected') {
		waitUntil(
			removeDiscardedArchives(getDb(env.DB), env.FILES, params.id).catch(() => {
				logger.error('Could not complete invoice cleanup; the next scheduled run will retry');
			})
		);
	}
	redirect(303, invoiceListUrl(url, result));
}
