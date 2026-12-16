import { dev } from '$app/env';
import { PUBLIC_LOG_LEVEL, PUBLIC_LOG_PRETTY } from '$app/env/public';
import pino from 'pino';

// A direct stream works in Vite SSR without starting a Pino transport worker.
const prettyStream =
	dev && PUBLIC_LOG_PRETTY
		? (await import('pino-pretty')).default({ colorize: true, sync: true })
		: undefined;

const logger = pino({ base: null, level: PUBLIC_LOG_LEVEL }, prettyStream);

export default logger;
