import { expect, test, vi } from 'vitest';

import logger from './logger.js';

vi.mock('$app/env', () => ({ dev: true }));
vi.mock('$app/env/public', () => ({ PUBLIC_LOG_LEVEL: 'debug', PUBLIC_LOG_PRETTY: true }));

test('initializes the pretty stream under Vite SSR', () => {
	expect(logger.isLevelEnabled('debug')).toBe(true);
	expect(logger.isLevelEnabled('trace')).toBe(false);
});
