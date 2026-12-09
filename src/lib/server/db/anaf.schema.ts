import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { session, user } from './auth.generated.js';

export type AnafEntityRegistration = {
	address: null | string;
	cif: string;
	environment: 'prod' | 'test';
	name: string;
	registrationNumber: null | string;
};

export const anafAuthorization = sqliteTable('anaf_authorization', {
	clientId: text('client_id').notNull(),
	entity: text('entity', { mode: 'json' }).$type<AnafEntityRegistration>(),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
	sessionId: text('session_id')
		.primaryKey()
		.references(() => session.id, { onDelete: 'cascade' }),
	stateHash: text('state_hash').notNull()
});

export const anafConnection = sqliteTable('anaf_connection', {
	clientId: text('client_id').notNull(),
	encryptedTokens: text('encrypted_tokens').notNull(),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
	reconnectRequired: integer('reconnect_required', { mode: 'boolean' }).notNull().default(false),
	refreshLease: text('refresh_lease'),
	refreshUntil: integer('refresh_until', { mode: 'timestamp_ms' }),
	userId: text('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' })
});
