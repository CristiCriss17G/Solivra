import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { user } from './auth.generated.js';

export const accountInvitation = sqliteTable('account_invitation', {
	email: text('email').primaryKey(),
	expiresAt: integer('expires_at').notNull(),
	invitedBy: text('invited_by')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	sentAt: integer('sent_at').notNull()
});

export const invoiceEmailSubscription = sqliteTable('invoice_email_subscription', {
	lastEvent: integer('last_event').notNull(),
	leaseId: text('lease_id'),
	leaseUntil: integer('lease_until'),
	locale: text('locale', { enum: ['en', 'ro'] }).notNull(),
	userId: text('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' })
});
