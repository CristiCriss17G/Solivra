import { error, fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { z } from 'zod';

import { getLocale } from '#lib/paraglide/runtime.js';
import {
	accessChanges,
	changeAccountAccess,
	isAdmin,
	listManagedAccounts
} from '#lib/server/auth/access.js';
import { inviteAccount, listInvitations } from '#lib/server/auth/invitations.js';

import type { Actions, PageServerLoad } from './$types';

const changeRequest = z.object({ change: z.enum(accessChanges), userId: z.string().min(1) });

export async function load({ locals, request }: Parameters<PageServerLoad>[0]) {
	if (!isAdmin(locals.user)) error(403);
	const [accounts, invitations] = await Promise.all([
		listManagedAccounts(locals, request.headers),
		listInvitations(env.DB, locals.user)
	]);
	return { accounts, invitations };
}

export const actions = {
	change: async ({ locals, request }) => {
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
	},
	invite: async ({ locals, request }) => {
		if (!isAdmin(locals.user)) error(403);
		if (!EMAIL_FROM_ADDRESS || !ORIGIN) return fail(503, { invite: 'delivery_failed' } as const);
		const result = await inviteAccount(
			env.DB,
			locals.user,
			(await request.formData()).get('email'),
			{
				binding: env.EMAIL,
				from: EMAIL_FROM_ADDRESS,
				locale: getLocale(),
				origin: ORIGIN
			}
		);
		if (result === 'forbidden') error(403);
		if (result === 'sent') return { invite: result } as const;
		const statuses = { delivery_failed: 503, existing: 409, invalid: 400, recent: 429 };
		return fail(statuses[result], { invite: result } as const);
	}
} satisfies Actions;
import { EMAIL_FROM_ADDRESS, ORIGIN } from '$app/env/private';
