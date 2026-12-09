import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import type { getAccountProfile } from '#lib/server/account/profile.js';

type Profile = NonNullable<Awaited<ReturnType<typeof getAccountProfile>>>;

export function createAccountMcpHandler(profile: Profile) {
	return createMcpHandler(
		() => {
			const server = new McpServer({ name: 'Account tools', version: '1.0.0' });
			server.registerTool(
				'get_account_profile',
				{
					annotations: { openWorldHint: false, readOnlyHint: true },
					description: 'Read your display name and whether your email address is verified.',
					inputSchema: z.strictObject({}),
					outputSchema: z.object({ emailVerified: z.boolean(), name: z.string() }),
					title: 'Get account profile'
				},
				async () => ({
					content: [{ text: JSON.stringify(profile), type: 'text' }],
					structuredContent: profile
				})
			);
			return server;
		},
		{ legacy: 'stateless' }
	);
}
