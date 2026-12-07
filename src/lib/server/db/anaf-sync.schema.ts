import { integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { user } from './auth.generated.js';

export const anafWatch = sqliteTable(
	'anaf_watch',
	{
		cif: text('cif').notNull(),
		environment: text('environment', { enum: ['prod', 'test'] }).notNull(),
		id: text('id').primaryKey(),
		lastScannedAt: integer('last_scanned_at'),
		runId: text('run_id'),
		runUntil: integer('run_until'),
		scanFrom: integer('scan_from'),
		scanPage: integer('scan_page'),
		scanTo: integer('scan_to'),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' })
	},
	(table) => [uniqueIndex('anaf_watch_scope_idx').on(table.userId, table.environment, table.cif)]
);

export const anafPendingInvoice = sqliteTable(
	'anaf_pending_invoice',
	{
		attempts: integer('attempts').notNull().default(0),
		direction: text('direction', { enum: ['received', 'sent'] }).notNull(),
		messageId: text('message_id').notNull(),
		watchId: text('watch_id')
			.notNull()
			.references(() => anafWatch.id, { onDelete: 'cascade' })
	},
	(table) => [primaryKey({ columns: [table.watchId, table.messageId] })]
);
