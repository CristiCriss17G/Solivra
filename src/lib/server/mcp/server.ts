import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import type { getAccountProfile } from '#lib/server/account/profile.js';
import type { Database } from '#lib/server/db/database.js';
import type { IntegrationPrincipal } from '#lib/server/integrations/access.js';

import {
	entityListSchema,
	getIntegrationInvoice,
	invoiceDetailSchema,
	invoiceListSchema,
	invoiceQuery,
	listIntegrationEntities,
	listIntegrationInvoices
} from '#lib/server/integrations/invoices.js';

type McpContext = {
	db: Database;
	files: R2Bucket;
	principal?: IntegrationPrincipal;
	profile?: Profile;
};
type Profile = NonNullable<Awaited<ReturnType<typeof getAccountProfile>>>;
const readOnlyTool = { openWorldHint: false, readOnlyHint: true };

export function createSolivraMcpHandler({ db, files, principal, profile }: McpContext) {
	return createMcpHandler(
		() => {
			const server = new McpServer({ name: 'Solivra', version: '1.0.0' });
			if (profile)
				server.registerTool(
					'get_account_profile',
					{
						annotations: readOnlyTool,
						description: 'Read your display name and whether your email address is verified.',
						inputSchema: z.strictObject({}),
						outputSchema: z.object({ emailVerified: z.boolean(), name: z.string() }),
						title: 'Get account profile'
					},
					async () => toolResult(profile)
				);
			if (principal) {
				server.registerTool(
					'list_entities',
					{
						annotations: readOnlyTool,
						description: 'List the entities this connection has permission to read.',
						inputSchema: z.strictObject({}),
						outputSchema: entityListSchema,
						title: 'List accessible entities'
					},
					async () => toolResult(await listIntegrationEntities(db, principal))
				);
				server.registerTool(
					'list_invoices',
					{
						annotations: readOnlyTool,
						description:
							'List accepted invoices. Filter by entity UUID, issue dates or direction. Pass nextCursor as cursor for the next page.',
						inputSchema: invoiceQuery,
						outputSchema: invoiceListSchema,
						title: 'List archived invoices'
					},
					async (input) => toolResult(await listIntegrationInvoices(db, principal, input))
				);
				server.registerTool(
					'get_invoice',
					{
						annotations: readOnlyTool,
						description: 'Read an accepted invoice and its line items using the invoice UUID.',
						inputSchema: z.strictObject({ id: z.uuidv7() }),
						outputSchema: invoiceDetailSchema,
						title: 'Get archived invoice'
					},
					async ({ id }) => {
						const invoice = await getIntegrationInvoice(db, files, principal, id);
						if (invoice) return toolResult(invoice);
						return { content: [{ text: 'Invoice not found.', type: 'text' }], isError: true };
					}
				);
			}
			return server;
		},
		{ legacy: 'stateless' }
	);
}

function toolResult<T extends Record<string, unknown>>(value: T) {
	return {
		content: [{ text: JSON.stringify(value), type: 'text' as const }],
		structuredContent: value
	};
}
