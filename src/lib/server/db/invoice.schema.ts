import { isNotNull, isNull } from 'drizzle-orm';
import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';

import { user } from './auth.generated.js';
import { anafEntity } from './entity.schema.js';

export const invoice = sqliteTable(
	'invoice',
	{
		acceptedAt: integer('accepted_at'),
		archiveKey: text('archive_key').notNull(),
		cif: text('cif').notNull(),
		currency: text('currency').notNull(),
		customerCif: text('customer_cif'),
		customerName: text('customer_name'),
		direction: text('direction', { enum: ['received', 'sent'] }).notNull(),
		entityId: text('entity_id').references(() => anafEntity.id),
		environment: text('environment', { enum: ['prod', 'test'] }).notNull(),
		expiresAt: integer('expires_at'),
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
		uniqueIndex('invoice_entity_source_idx').on(table.entityId, table.messageId),
		index('invoice_review_expiry_idx').on(table.expiresAt).where(isNull(table.acceptedAt))
	]
);

export const invoiceReceipt = sqliteTable(
	'invoice_receipt',
	{
		archiveKey: text('archive_key'),
		discarded: text('discarded', { enum: ['rejected', 'expired'] }),
		entityId: text('entity_id')
			.notNull()
			.references(() => anafEntity.id),
		invoiceId: text('invoice_id').notNull(),
		messageId: text('message_id').notNull()
	},
	(table) => [
		primaryKey({ columns: [table.entityId, table.messageId] }),
		uniqueIndex('invoice_receipt_id_idx').on(table.invoiceId),
		index('invoice_receipt_cleanup_idx').on(table.invoiceId).where(isNotNull(table.archiveKey))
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
