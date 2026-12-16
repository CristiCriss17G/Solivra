import { betterAuth } from 'better-auth/minimal';

import { createAuthOptions } from './options.js';

// The CLI needs plugin metadata only. This entry point has no Worker or SvelteKit imports.
export const auth = betterAuth(
	createAuthOptions(
		'http://localhost:5173',
		'schema-generation-only-no-runtime-access',
		async () => {
			throw new Error('Schema generation cannot send email');
		},
		true
	)
);
