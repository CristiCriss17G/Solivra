import { and, eq, exists, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';

import type { Database } from '../db/database.js';

import {
	invoiceCount,
	newestInvoiceEvent,
	pendingInvoiceEventCount
} from '../anaf/invoice-notifications.js';
import { isApproved } from '../auth/approval.js';
import { user } from '../db/auth.generated.js';
import { invoiceEmailSubscription } from '../db/engagement.schema.js';
import { sendTextMail } from './transactional.js';

type MailSettings = { binding: Env['EMAIL']; from: string; origin: string };
const deliveryBudget = 60_000;

export async function deliverInvoiceEmails(db: Database, settings: MailSettings) {
	const newest = await newestInvoiceEvent(db);
	if (newest === null) return 0;
	const started = Date.now();
	const candidates = await db
		.select({ id: invoiceEmailSubscription.userId })
		.from(invoiceEmailSubscription)
		.where(dueAccounts(db, newest, started))
		.orderBy(invoiceEmailSubscription.lastEvent)
		.limit(100);
	let sent = 0;
	for (const { id } of candidates) {
		const now = Date.now();
		if (now - started >= deliveryBudget) break;
		const leaseId = uuidv7();
		const [subscription] = await db
			.update(invoiceEmailSubscription)
			.set({ leaseId, leaseUntil: now + deliveryBudget })
			.where(and(eq(invoiceEmailSubscription.userId, id), dueAccounts(db, newest, now)))
			.returning();
		if (!subscription) continue;

		const ownsLease = and(
			eq(invoiceEmailSubscription.userId, id),
			eq(invoiceEmailSubscription.leaseId, leaseId)
		);
		let delivered = false;
		try {
			const total = await pendingInvoiceEventCount(db, subscription.lastEvent, newest);
			const [account] = await db
				.select({ email: user.email })
				.from(user)
				.innerJoin(invoiceEmailSubscription, eq(invoiceEmailSubscription.userId, user.id))
				.where(and(ownsLease, approvedMailbox()));
			if (account && total) {
				const message = invoiceCount(total, subscription.locale);
				await sendTextMail(settings.binding, {
					from: settings.from,
					subject: `Solivra · ${message}`,
					text: `${message}.\n\n${new URL('/invoices', settings.origin).href}`,
					to: account.email
				});
				sent++;
			}
			delivered = Boolean(account);
		} catch {
			console.warn('Invoice email delivery will retry');
		} finally {
			await db
				.update(invoiceEmailSubscription)
				.set({
					lastEvent: delivered ? newest : subscription.lastEvent,
					leaseId: null,
					leaseUntil: null
				})
				.where(ownsLease);
		}
	}
	return sent;
}

export async function hasInvoiceEmail(db: Database, account: App.Locals['user']) {
	if (!account?.emailVerified || !isApproved(account)) return false;
	const [row] = await db
		.select({ id: invoiceEmailSubscription.userId })
		.from(invoiceEmailSubscription)
		.where(eq(invoiceEmailSubscription.userId, account.id));
	return Boolean(row);
}

export async function setInvoiceEmail(
	db: Database,
	account: App.Locals['user'],
	enabled: boolean,
	locale: 'en' | 'ro'
) {
	if (!account || !isApproved(account)) return false;
	if (!enabled) {
		await db
			.delete(invoiceEmailSubscription)
			.where(eq(invoiceEmailSubscription.userId, account.id));
		return true;
	}
	if (!account.emailVerified) return false;
	const latest = await newestInvoiceEvent(db);
	await db
		.insert(invoiceEmailSubscription)
		.values({ lastEvent: latest ?? 0, locale, userId: account.id })
		.onConflictDoUpdate({ set: { locale }, target: invoiceEmailSubscription.userId });
	return true;
}

function approvedMailbox() {
	return and(
		eq(user.emailVerified, true),
		isNotNull(user.approvedAt),
		or(isNull(user.banned), eq(user.banned, false))
	);
}

function dueAccounts(db: Database, newest: number, now: number) {
	const approved = db
		.select({ id: user.id })
		.from(user)
		.where(and(eq(user.id, invoiceEmailSubscription.userId), approvedMailbox()));
	return and(
		lt(invoiceEmailSubscription.lastEvent, newest),
		or(isNull(invoiceEmailSubscription.leaseUntil), lte(invoiceEmailSubscription.leaseUntil, now)),
		exists(approved)
	);
}
