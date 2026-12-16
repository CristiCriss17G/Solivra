import { getAccountProfile } from '#lib/server/account/profile.js';

import type { RequestHandler } from './$types';

export async function GET({ locals }: Parameters<RequestHandler>[0]) {
	const headers = { 'cache-control': 'private, no-store' };
	if (!locals.user) return new Response(null, { headers, status: 401 });
	const profile = await getAccountProfile(locals.user.id);
	if (!profile) return new Response(null, { headers, status: 404 });
	return Response.json(profile, { headers });
}
