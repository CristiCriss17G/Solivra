import { invoiceApiJson, withInvoiceApi } from '#lib/server/integrations/http.js';
import { listIntegrationEntities } from '#lib/server/integrations/invoices.js';

import type { RequestHandler } from './$types';

export function GET({ locals, request }: Parameters<RequestHandler>[0]) {
	return withInvoiceApi(locals, request, async (db, principal) =>
		invoiceApiJson(await listIntegrationEntities(db, principal))
	);
}
