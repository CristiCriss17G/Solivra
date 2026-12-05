import { dev } from '$app/env';
import { drizzle } from 'drizzle-orm/d1';

import { authRelations } from './auth.schema.js';

export function createDb(binding: D1Database) {
	return drizzle(binding, { logger: dev, relations: authRelations });
}
