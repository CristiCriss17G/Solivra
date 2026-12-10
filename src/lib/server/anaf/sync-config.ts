import { z } from 'zod';

const config = z.object({
	ANAF_CLIENT_ID: z.string().trim().min(1),
	ANAF_CLIENT_SECRET: z.string().trim().min(1),
	ANAF_ENV: z.enum(['test', 'prod']).default('test'),
	ANAF_TOKEN_ENCRYPTION_KEY: z.base64url().length(43)
});

export type AnafSyncConfig = NonNullable<ReturnType<typeof readAnafSyncConfig>>;

export function readAnafSyncConfig(bindings: unknown) {
	const { data } = config.safeParse(bindings);
	if (!data) return;
	return {
		clientId: data.ANAF_CLIENT_ID,
		clientSecret: data.ANAF_CLIENT_SECRET,
		encryptionKey: data.ANAF_TOKEN_ENCRYPTION_KEY,
		environment: data.ANAF_ENV
	};
}
