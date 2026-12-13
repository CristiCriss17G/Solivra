import { invoiceApiJson, withInvoiceApi } from '#lib/server/integrations/http.js';
import { invoiceQuery, listIntegrationInvoices } from '#lib/server/integrations/invoices.js';

import type { RequestHandler } from './$types';

export function GET({ locals, request, url }: Parameters<RequestHandler>[0]) {
	return withInvoiceApi(locals, request, async (db, principal) => {
		const inputs = Object.fromEntries(url.searchParams);
		if (url.searchParams.size !== Object.keys(inputs).length)
			return invoiceApiJson({ error: 'invalid_query' }, 400);
		const parsed = invoiceQuery.safeParse({
			...inputs,
			limit: inputs.limit === undefined ? undefined : Number(inputs.limit)
		});
		if (!parsed.success) return invoiceApiJson({ error: 'invalid_query' }, 400);
		return invoiceApiJson(await listIntegrationInvoices(db, principal, parsed.data));
	});
}
