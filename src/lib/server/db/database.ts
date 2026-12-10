import type { Logger } from 'drizzle-orm';

import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';

import { authRelations } from './auth.schema.js';

export type Database = DrizzleD1Database<typeof authRelations>;

export function createDatabaseAccessor({ logger }: { logger: boolean | Logger }) {
	const databases = new WeakMap<D1Database, Database>();
	return function getDb(binding: D1Database) {
		const existing = databases.get(binding);
		if (existing) return existing;

		const db = drizzle(binding, { logger, relations: authRelations });
		databases.set(binding, db);
		return db;
	};
}
