import { integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { anafConnection } from './anaf.schema.js';

export const anafEntity = sqliteTable(
	'anaf_entity',
	{
		address: text('address'),
		cif: text('cif').notNull(),
		connectionUserId: text('connection_user_id').references(() => anafConnection.userId, {
			onDelete: 'set null'
		}),
		deletingAt: integer('deleting_at'),
		environment: text('environment', { enum: ['prod', 'test'] }).notNull(),
		id: text('id').primaryKey(),
		initialScanComplete: integer('initial_scan_complete', { mode: 'boolean' })
			.notNull()
			.default(false),
		lastScannedAt: integer('last_scanned_at'),
		name: text('name').notNull(),
		registrationNumber: text('registration_number'),
		runId: text('run_id'),
		runUntil: integer('run_until'),
		scanFrom: integer('scan_from'),
		scanPage: integer('scan_page'),
		scanTo: integer('scan_to'),
		syncError: text('sync_error')
	},
	(table) => [uniqueIndex('anaf_entity_scope_idx').on(table.environment, table.cif)]
);

export const anafEntityPendingInvoice = sqliteTable(
	'anaf_entity_pending_invoice',
	{
		attempts: integer('attempts').notNull().default(0),
		direction: text('direction', { enum: ['received', 'sent'] }).notNull(),
		entityId: text('entity_id')
			.notNull()
			.references(() => anafEntity.id, { onDelete: 'cascade' }),
		messageId: text('message_id').notNull(),
		notify: integer('notify', { mode: 'boolean' }).notNull().default(false)
	},
	(table) => [primaryKey({ columns: [table.entityId, table.messageId] })]
);
