export const invoiceReadScope = 'invoices:read';
export const mcpReadScope = 'account:read';

export function signedOAuthQuery(params: URLSearchParams) {
	const query = params.toString();
	if (query.length <= 16_000 && params.get('client_id') && params.get('sig')) return query;
}
