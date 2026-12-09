import { isNull } from 'drizzle-orm';
import { integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { user } from './auth.generated.js';
import { anafEntity } from './entity.schema.js';

export const invoice = sqliteTable(
	'invoice',
	{
		archiveKey: text('archive_key').notNull(),
		cif: text('cif').notNull(),
		currency: text('currency').notNull(),
		customerCif: text('customer_cif'),
		customerName: text('customer_name'),
		direction: text('direction', { enum: ['received', 'sent'] }).notNull(),
		entityId: text('entity_id').references(() => anafEntity.id),
		environment: text('environment', { enum: ['prod', 'test'] }).notNull(),
		id: text('id').primaryKey(),
		issueDate: text('issue_date').notNull(),
		itemCount: integer('item_count'),
		messageId: text('message_id').notNull(),
		number: text('number').notNull(),
		supplierCif: text('supplier_cif'),
		supplierName: text('supplier_name'),
		total: text('total').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' })
	},
	(table) => [
		uniqueIndex('invoice_source_idx')
			.on(table.userId, table.environment, table.cif, table.messageId)
			.where(isNull(table.entityId)),
		uniqueIndex('invoice_entity_source_idx').on(table.entityId, table.messageId)
	]
);

export const invoiceItem = sqliteTable(
	'invoice_item',
	{
		description: text('description'),
		invoiceId: text('invoice_id')
			.notNull()
			.references(() => invoice.id, { onDelete: 'cascade' }),
		lineId: text('line_id'),
		name: text('name'),
		netAmount: text('net_amount'),
		position: integer('position').notNull(),
		priceBaseQuantity: text('price_base_quantity'),
		quantity: text('quantity'),
		sellerCode: text('seller_code'),
		unit: text('unit'),
		unitPrice: text('unit_price'),
		vatRate: text('vat_rate')
	},
	(table) => [primaryKey({ columns: [table.invoiceId, table.position] })]
);
