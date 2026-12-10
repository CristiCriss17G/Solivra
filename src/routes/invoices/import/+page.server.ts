import { resolve } from '$app/paths';
import { error, fail, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import {
	AnafApiError,
	anafDownloadId,
	invoiceDirection,
	listMessages,
	normalizeEntityCif
} from '#lib/server/anaf/client.js';
import { getAnafContext } from '#lib/server/anaf/config.js';
import { findEntityId } from '#lib/server/anaf/entities.js';
import { InvoiceArchiveError } from '#lib/server/anaf/invoice-archive.js';
import { readInvoiceDocument } from '#lib/server/anaf/invoice-import.js';
import {
	findImportedInvoice,
	type InvoiceSource,
	saveInvoice
} from '#lib/server/anaf/invoice-storage.js';
import { createAnafRequest } from '#lib/server/anaf/storage.js';
import { getDb } from '#lib/server/db/index.js';

import type { Actions } from './$types';

const digestSchema = z.string().regex(/^[a-f0-9]{64}$/);

export const actions = {
	confirm: async ({ locals, request }) => {
		const form = await request.formData();
		const { context, source } = await readSource(locals, form);
		const expectedDigest = digestSchema.safeParse(form.get('digest')).data;
		if (!expectedDigest) return fail(400, { reason: 'invoice_changed' } as const);
		if (await findImportedInvoice(getDb(env.DB), source)) return showInvoices('existing');

		return runImportAction(async () => {
			const archive = await readVerifiedInvoice(context, source);
			if (archive.digest !== expectedDigest)
				return fail(409, { reason: 'invoice_changed' } as const);
			let created: boolean;
			try {
				created = await saveInvoice(getDb(env.DB), env.FILES, source, archive.direction, archive);
			} catch {
				return fail(503, {
					preview: invoicePreview(source, archive),
					reason: 'import_storage'
				} as const);
			}
			return showInvoices(created ? 'imported' : 'existing');
		});
	},
	preview: async ({ locals, request }) => {
		const { context, source } = await readSource(locals, await request.formData());
		if (await findImportedInvoice(getDb(env.DB), source)) return showInvoices('existing');

		return runImportAction(async () => ({
			preview: invoicePreview(source, await readVerifiedInvoice(context, source))
		}));
	}
} satisfies Actions;

class InvoiceNotListed extends Error {}

function invoicePreview(
	{ cif, environment, messageId }: InvoiceSource,
	{ digest, direction, document }: Awaited<ReturnType<typeof readVerifiedInvoice>>
) {
	const { items, ...summary } = document;
	return {
		cif,
		digest,
		direction,
		document: summary,
		environment,
		itemCount: items.length,
		messageId
	};
}

async function readSource(locals: App.Locals, form: FormData) {
	const context = getAnafContext(locals);
	if (!context) error(409);
	const { config, userId } = context;
	const cif = normalizeEntityCif(form.get('cif'));
	const messageId = anafDownloadId.safeParse(form.get('id')).data;
	if (!cif || !messageId || config.environment !== form.get('environment')) error(400);
	const entityId = await findEntityId(env.DB, { cif, environment: config.environment });
	if (!entityId) error(409);
	return { context, source: { cif, entityId, environment: config.environment, messageId, userId } };
}

async function readVerifiedInvoice(
	context: NonNullable<ReturnType<typeof getAnafContext>>,
	source: InvoiceSource
) {
	const request = createAnafRequest(getDb(env.DB), source.userId, context.config);
	const messages = await request((token) => listMessages(token, source.environment, source.cif));
	const match = messages.find(({ id }) => id === source.messageId);
	const direction = invoiceDirection(match?.tip);
	if (!direction) throw new InvoiceNotListed();
	return {
		...(await readInvoiceDocument(request, source.environment, source.messageId)),
		direction
	};
}

async function runImportAction<T>(operation: () => Promise<T>) {
	try {
		return await operation();
	} catch (error) {
		if (error instanceof InvoiceArchiveError) return fail(422, { reason: error.reason });
		if (error instanceof InvoiceNotListed)
			return fail(404, { reason: 'invoice_not_listed' } as const);
		if (error instanceof AnafApiError) return fail(error.status, { reason: error.reason });
		throw error;
	}
}

function showInvoices(status: 'existing' | 'imported') {
	redirect(303, `${resolve('/invoices')}?status=${status}`);
}
