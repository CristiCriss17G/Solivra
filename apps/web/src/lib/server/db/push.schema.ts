import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { user } from './auth.generated.js';
import { invoice } from './invoice.schema.js';

export const pushInvoiceEvent = sqliteTable(
	'push_invoice_event',
	{
		createdAt: integer('created_at').notNull(),
		invoiceId: text('invoice_id')
			.notNull()
			.references(() => invoice.id, { onDelete: 'cascade' }),
		sequence: integer('sequence').primaryKey({ autoIncrement: true })
	},
	(table) => [
		index('push_invoice_event_created_idx').on(table.createdAt),
		uniqueIndex('push_invoice_event_invoice_idx').on(table.invoiceId)
	]
);

export const pushSubscription = sqliteTable(
	'push_subscription',
	{
		auth: text('auth').notNull(),
		endpoint: text('endpoint').primaryKey(),
		lastEvent: integer('last_event').notNull(),
		leaseId: text('lease_id'),
		leaseUntil: integer('lease_until'),
		locale: text('locale', { enum: ['en', 'ro'] }).notNull(),
		p256dh: text('p256dh').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' })
	},
	(table) => [index('push_subscription_user_idx').on(table.userId)]
);
