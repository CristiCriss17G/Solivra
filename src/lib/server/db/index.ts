import { dev } from '$app/env';

import { createDatabaseAccessor } from './database.js';

export const getDb = createDatabaseAccessor({ logger: dev });
