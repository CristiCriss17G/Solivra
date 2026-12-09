import { dev } from '$app/env';
import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';

import { authRelations } from './auth.schema.js';

const databases = new WeakMap<D1Database, DrizzleD1Database<typeof authRelations>>();

export function getDb(binding: D1Database) {
	const existing = databases.get(binding);
	if (existing) return existing;

	const db = drizzle(binding, { logger: dev, relations: authRelations });
	databases.set(binding, db);
	return db;
}
