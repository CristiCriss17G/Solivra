import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { invoiceApiJson, withInvoiceApi } from '#lib/server/integrations/http.js';
import { getIntegrationInvoice } from '#lib/server/integrations/invoices.js';

import type { RequestHandler } from './$types';

export function GET({ locals, params, request }: Parameters<RequestHandler>[0]) {
	return withInvoiceApi(locals, request, async (db, principal) => {
		const id = z.uuidv7().safeParse(params.id).data;
		const invoice = id ? await getIntegrationInvoice(db, env.FILES, principal, id) : undefined;
		if (!invoice) return invoiceApiJson({ error: 'invoice_not_found' }, 404);
		return invoiceApiJson(invoice);
	});
}
