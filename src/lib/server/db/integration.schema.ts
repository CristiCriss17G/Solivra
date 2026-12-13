import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { oauthClient, user } from './auth.generated.js';
import { anafEntity } from './entity.schema.js';

export const invoiceApiGrant = sqliteTable(
	'invoice_api_grant',
	{
		clientId: text('client_id')
			.notNull()
			.references(() => oauthClient.clientId, { onDelete: 'cascade' }),
		entityId: text('entity_id')
			.notNull()
			.references(() => anafEntity.id, { onDelete: 'cascade' })
	},
	(table) => [primaryKey({ columns: [table.clientId, table.entityId] })]
);

export const invoiceMcpGrant = sqliteTable(
	'invoice_mcp_grant',
	{
		clientId: text('client_id')
			.notNull()
			.references(() => oauthClient.clientId, { onDelete: 'cascade' }),
		entityId: text('entity_id')
			.notNull()
			.references(() => anafEntity.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' })
	},
	(table) => [primaryKey({ columns: [table.clientId, table.userId, table.entityId] })]
);
