import { env } from 'cloudflare:workers';

import * as m from '#lib/paraglide/messages.js';
import { getInvoicePdf } from '#lib/server/anaf/invoice-pdf.js';
import { getDb } from '#lib/server/db/index.js';

import type { RequestHandler } from './$types';

const privateHeaders = {
	'cache-control': 'private, no-store',
	'referrer-policy': 'no-referrer',
	'x-content-type-options': 'nosniff'
};

export async function GET({ locals, params }: Parameters<RequestHandler>[0]) {
	if (!locals.user) return new Response(null, { headers: privateHeaders, status: 401 });
	const result = await getInvoicePdf(getDb(env.DB), env.FILES, locals.user, params.id);
	if (result.status !== 200) {
		const errors = {
			archive_limit: m.invoice_archive_limit,
			unsupported_invoice: m.invoice_unsupported
		};
		const message = result.status === 422 ? errors[result.reason]() : m.invoice_pdf_unavailable();
		return new Response(message, { headers: privateHeaders, status: result.status });
	}
	return new Response(result.bytes, {
		headers: {
			...privateHeaders,
			'content-disposition': `attachment; filename="${result.filename}"`,
			'content-type': 'application/pdf'
		}
	});
}
