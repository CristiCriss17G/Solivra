import { and, eq, exists, gt, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { z } from 'zod';

import type { Locale } from '#lib/paraglide/runtime.js';

import * as m from '#lib/paraglide/messages.js';

import type { Database } from '../db/database.js';

import { user } from '../db/auth.generated.js';
import { createDatabaseAccessor } from '../db/database.js';
import { accountInvitation } from '../db/engagement.schema.js';
import { sendTextMail } from '../email/transactional.js';
import { isAdmin, isApproved } from './approval.js';

const getDb = createDatabaseAccessor({ logger: false });
const sevenDays = 7 * 86_400_000;
const resendDelay = 60_000;
const inviter = alias(user, 'inviter');

export async function approveInvitedAccount(
	binding: D1Database,
	account: NonNullable<App.Locals['user']>
) {
	if (!account.emailVerified || account.banned || isApproved(account)) return account;
	const db = getDb(binding);
	const email = account.email.toLowerCase();
	const now = new Date();
	const activeInvite = db
		.select({ email: accountInvitation.email })
		.from(accountInvitation)
		.innerJoin(inviter, eq(accountInvitation.invitedBy, inviter.id))
		.where(
			and(
				eq(accountInvitation.email, email),
				gt(accountInvitation.expiresAt, now.getTime()),
				eq(inviter.role, 'admin'),
				isNotNull(inviter.approvedAt),
				or(isNull(inviter.banned), eq(inviter.banned, false))
			)
		);
	if (!(await activeInvite).length) return account;
	const scope = and(
		eq(user.id, account.id),
		eq(user.email, account.email),
		eq(user.emailVerified, true),
		or(isNull(user.banned), eq(user.banned, false))
	);
	const approved = db
		.select({ id: user.id })
		.from(user)
		.where(and(scope, isNotNull(user.approvedAt)));
	const [[updated]] = await db.batch([
		db
			.update(user)
			.set({ approvedAt: now, role: 'user' })
			.where(and(scope, isNull(user.approvedAt), exists(activeInvite)))
			.returning({ approvedAt: user.approvedAt, role: user.role }),
		db.delete(accountInvitation).where(and(eq(accountInvitation.email, email), exists(approved)))
	]);
	return updated ? { ...account, ...updated } : account;
}

export async function inviteAccount(
	binding: D1Database,
	actor: App.Locals['user'],
	input: unknown,
	{
		binding: emailBinding,
		from,
		locale,
		origin
	}: { binding: Env['EMAIL']; from: string; locale: Locale; origin: string }
) {
	if (!actor || !isAdmin(actor)) return 'forbidden';
	const email = z
		.email()
		.max(254)
		.safeParse(typeof input === 'string' ? input.trim().toLowerCase() : input).data;
	if (!email) return 'invalid';
	const db = getDb(binding);
	const admin = currentAdmin(db, actor.id);
	if (!(await admin).length) return 'forbidden';
	const [existing] = await db
		.select({ approvedAt: user.approvedAt, banned: user.banned })
		.from(user)
		.where(eq(user.email, email));
	if (existing?.banned || existing?.approvedAt) return 'existing';

	const sentAt = Date.now();
	const [claimed] = await db
		.insert(accountInvitation)
		.values({ email, expiresAt: sentAt, invitedBy: actor.id, sentAt })
		.onConflictDoUpdate({
			set: { expiresAt: sentAt, invitedBy: actor.id, sentAt },
			setWhere: lte(accountInvitation.sentAt, sentAt - resendDelay),
			target: accountInvitation.email
		})
		.returning({ email: accountInvitation.email });
	if (!claimed) return 'recent';
	const reservation = and(eq(accountInvitation.email, email), eq(accountInvitation.sentAt, sentAt));
	try {
		await sendTextMail(emailBinding, {
			from,
			subject: m.invite_subject({}, { locale }),
			text: `${m.invite_body({}, { locale })}\n\n${new URL('/account', origin).href}`,
			to: email
		});
	} catch {
		await db.delete(accountInvitation).where(reservation);
		return 'delivery_failed';
	}
	await db
		.update(accountInvitation)
		.set({ expiresAt: Date.now() + sevenDays })
		.where(reservation);
	return 'sent';
}

export async function listInvitations(binding: D1Database, actor: App.Locals['user']) {
	if (!isAdmin(actor)) return [];
	return getDb(binding)
		.select({ email: accountInvitation.email, expiresAt: accountInvitation.expiresAt })
		.from(accountInvitation)
		.where(gt(accountInvitation.expiresAt, Date.now()))
		.orderBy(accountInvitation.email);
}

function currentAdmin(db: Database, id: string) {
	return db
		.select({ id: user.id })
		.from(user)
		.where(
			and(
				eq(user.id, id),
				eq(user.role, 'admin'),
				isNotNull(user.approvedAt),
				or(isNull(user.banned), eq(user.banned, false))
			)
		);
}
