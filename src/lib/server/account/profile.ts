import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';

import { isApproved } from '#lib/server/auth/access.js';
import { createDb } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';

export async function getAccountProfile(userId: string) {
	const db = createDb(env.DB, { logQueries: false });
	const [profile] = await db
		.select({
			approvedAt: user.approvedAt,
			banned: user.banned,
			emailVerified: user.emailVerified,
			name: user.name
		})
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	if (!profile || !isApproved(profile)) return null;
	return { emailVerified: profile.emailVerified, name: profile.name };
}
