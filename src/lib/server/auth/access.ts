import { and, eq, exists, inArray, isNotNull, isNull, ne, notExists, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

import { getDb } from '#lib/server/db/index.js';
import { accountInvitation, user } from '#lib/server/db/schema.js';

import { isAdmin } from './approval.js';

export { isAdmin, isApproved } from './approval.js';
type SessionUser = NonNullable<App.Locals['user']>;

export const accessChanges = ['approve', 'revoke', 'promote', 'demote'] as const;
type AccessChange = (typeof accessChanges)[number];

export async function changeAccountAccess(
	binding: D1Database,
	actorId: string,
	accountId: string,
	change: AccessChange
) {
	const db = getDb(binding);
	const actor = alias(user, 'acting_admin');
	const authorized = db
		.select({ id: actor.id })
		.from(actor)
		.where(
			and(
				eq(actor.id, actorId),
				eq(actor.role, 'admin'),
				isNotNull(actor.approvedAt),
				or(isNull(actor.banned), eq(actor.banned, false))
			)
		);
	const transitions = {
		approve: { fields: { approvedAt: new Date() }, when: isNull(user.approvedAt) },
		demote: { fields: { role: 'user' }, when: eq(user.role, 'admin') },
		promote: {
			fields: { role: 'admin' },
			when: and(isNotNull(user.approvedAt), or(isNull(user.role), ne(user.role, 'admin')))
		},
		revoke: { fields: { approvedAt: null }, when: isNotNull(user.approvedAt) }
	};
	const { fields, when } = transitions[change];
	const target = and(
		eq(user.id, accountId),
		ne(user.id, actorId),
		when,
		or(isNull(user.banned), eq(user.banned, false)),
		exists(authorized)
	);
	const update = db.update(user).set(fields).where(target).returning({ id: user.id });
	if (change === 'approve' || change === 'revoke') {
		const email = db.select({ email: user.email }).from(user).where(target);
		const [, [updated]] = await db.batch([
			db.delete(accountInvitation).where(inArray(accountInvitation.email, email)),
			update
		]);
		return Boolean(updated);
	}
	const [updated] = await update;
	return Boolean(updated);
}

export async function initializeAdmin(
	binding: D1Database,
	account: SessionUser,
	initialEmail?: string
) {
	if (
		!initialEmail ||
		!account.emailVerified ||
		account.banned ||
		account.email !== initialEmail.toLowerCase() ||
		isAdmin(account)
	) {
		return account;
	}

	const db = getDb(binding);
	const adminAccount = alias(user, 'approved_admin');
	const approvedAdmin = db
		.select({ id: adminAccount.id })
		.from(adminAccount)
		.where(and(eq(adminAccount.role, 'admin'), isNotNull(adminAccount.approvedAt)));
	const [updated] = await db
		.update(user)
		.set({ approvedAt: new Date(), role: 'admin' })
		.where(
			and(
				eq(user.id, account.id),
				eq(user.email, account.email),
				eq(user.emailVerified, true),
				or(isNull(user.banned), eq(user.banned, false)),
				notExists(approvedAdmin)
			)
		)
		.returning({ approvedAt: user.approvedAt, role: user.role });
	return updated ? { ...account, ...updated } : account;
}

export async function listManagedAccounts(locals: App.Locals, headers: Headers) {
	const { users } = await locals.auth.api.listUsers({
		headers,
		query: { sortBy: 'createdAt', sortDirection: 'desc' }
	});
	return users.map((account) => ({
		admin: account.role === 'admin',
		approved: !account.banned && 'approvedAt' in account && Boolean(account.approvedAt),
		current: account.id === locals.user?.id,
		email: account.email,
		id: account.id,
		name: account.name
	}));
}
