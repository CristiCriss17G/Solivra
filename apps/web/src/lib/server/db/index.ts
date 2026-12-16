import { dev } from '$app/env';

import { createDatabaseAccessor } from './database.js';

export const getDb = createDatabaseAccessor({ logger: dev });
// Auth and integrations still log SQL locally, with credential and invoice parameters omitted.
export const getPrivateDb = createDatabaseAccessor({
	logger: dev && { logQuery: (query) => console.debug(query) }
});
