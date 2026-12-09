import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import {
	accessChanges,
	changeAccountAccess,
	isAdmin,
	listManagedAccounts
} from '#lib/server/auth/access.js';

import type { Actions, PageServerLoad } from './$types';

const changeRequest = z.object({ change: z.enum(accessChanges), userId: z.string().min(1) });

export async function load({ locals, request }: Parameters<PageServerLoad>[0]) {
	if (!isAdmin(locals.user)) error(403);
	return { accounts: await listManagedAccounts(locals, request.headers) };
}

export const actions = {
	default: async ({ locals, request }) => {
		if (!locals.user || !isAdmin(locals.user)) error(403);
		const form = await request.formData();
		const input = changeRequest.safeParse({
			change: form.get('change'),
			userId: form.get('userId')
		});
		if (!input.success || input.data.userId === locals.user.id) return fail(400, { failed: true });
		const { change, userId } = input.data;
		if (!(await changeAccountAccess(env.DB, locals.user.id, userId, change))) {
			return fail(409, { failed: true });
		}
		return { updated: true };
	}
} satisfies Actions;
