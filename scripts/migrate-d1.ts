import { spawnSync } from 'node:child_process';

import { d1 } from '../cloudflare.config.ts';

const [target, ...args] = process.argv.slice(2);
if (target !== 'local' && target !== 'development' && target !== 'production') {
	throw new Error('Choose a D1 migration target: local, development, or production.');
}

const mode = target === 'local' ? 'development' : target;
const local = target === 'local' ? ['--local'] : [];
if (
	target === 'local' &&
	!args.some((arg) => arg === '--persist-to' || arg.startsWith('--persist-to='))
) {
	local.push('--persist-to', process.env.SOLIVRA_STATE_DIR ?? '.wrangler/state');
}
const result = spawnSync(
	'cf',
	[
		'd1',
		'migrations',
		'apply',
		d1[mode].id,
		'--mode',
		mode,
		'--dir',
		'drizzle',
		'--pattern',
		'drizzle/*/migration.sql',
		...local,
		...args
	],
	{ stdio: 'inherit' }
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
