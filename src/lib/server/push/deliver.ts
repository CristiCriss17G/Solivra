import { and, count, eq, exists, gt, isNotNull, isNull, lt, lte, max, or } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';

import type { Database } from '../db/database.js';
import type { PushConfig } from './config.js';

import { user } from '../db/auth.generated.js';
import { invoice } from '../db/invoice.schema.js';
import { pushInvoiceEvent, pushSubscription } from '../db/push.schema.js';
import { sendWebPush } from './send.js';

const deliveryLease = 60_000;
const deliveryBudget = 60_000;
const eventRetention = 7 * 86_400_000;

export async function deliverInvoicePush(db: Database, config: PushConfig) {
	const [{ newest }] = await db
		.select({ newest: max(pushInvoiceEvent.sequence) })
		.from(pushInvoiceEvent);
	if (newest === null) return;

	const started = Date.now();
	const candidates = await db
		.select({ endpoint: pushSubscription.endpoint })
		.from(pushSubscription)
		.where(dueDevices(db, newest, started))
		.orderBy(pushSubscription.lastEvent)
		.limit(100);

	for (const { endpoint } of candidates) {
		const now = Date.now();
		if (now - started >= deliveryBudget) break;
		const leaseId = uuidv7();
		const [device] = await db
			.update(pushSubscription)
			.set({ leaseId, leaseUntil: now + deliveryLease })
			.where(and(eq(pushSubscription.endpoint, endpoint), dueDevices(db, newest, now)))
			.returning();
		if (!device) continue;
		await deliverDevice(db, config, device, leaseId, newest);
	}
}

export async function pruneInvoicePushEvents(db: Database) {
	await db
		.delete(pushInvoiceEvent)
		.where(lt(pushInvoiceEvent.createdAt, Date.now() - eventRetention));
}

async function deliverDevice(
	db: Database,
	config: PushConfig,
	device: typeof pushSubscription.$inferSelect,
	leaseId: string,
	newest: number
) {
	const ownsLease = and(
		eq(pushSubscription.endpoint, device.endpoint),
		eq(pushSubscription.leaseId, leaseId)
	);
	let delivered = false;
	try {
		const [{ total }] = await db
			.select({ total: count() })
			.from(pushInvoiceEvent)
			.innerJoin(invoice, eq(invoice.id, pushInvoiceEvent.invoiceId))
			.where(
				and(
					gt(pushInvoiceEvent.sequence, device.lastEvent),
					lte(pushInvoiceEvent.sequence, newest),
					isNull(invoice.acceptedAt),
					gt(invoice.expiresAt, Date.now())
				)
			);
		if (total === 0) {
			delivered = true;
			return;
		}
		const status = await sendWebPush(
			config,
			{ endpoint: device.endpoint, keys: { auth: device.auth, p256dh: device.p256dh } },
			{ body: invoiceCount(total, device.locale), path: '/invoices', title: 'Solivra' }
		);
		if (status === 404 || status === 410) {
			await db.delete(pushSubscription).where(ownsLease);
		} else if (status >= 200 && status < 300) {
			delivered = true;
		} else {
			console.warn('Invoice push delivery will retry', { status });
		}
	} catch {
		console.warn('Invoice push delivery will retry');
	} finally {
		await db
			.update(pushSubscription)
			.set({
				lastEvent: delivered ? newest : device.lastEvent,
				leaseId: null,
				leaseUntil: null
			})
			.where(ownsLease);
	}
}

function dueDevices(db: Database, newest: number, now: number) {
	const approved = db
		.select({ id: user.id })
		.from(user)
		.where(
			and(
				eq(user.id, pushSubscription.userId),
				isNotNull(user.approvedAt),
				or(isNull(user.banned), eq(user.banned, false))
			)
		);
	return and(
		lt(pushSubscription.lastEvent, newest),
		or(isNull(pushSubscription.leaseUntil), lte(pushSubscription.leaseUntil, now)),
		exists(approved)
	);
}

function invoiceCount(total: number, locale: 'en' | 'ro') {
	if (locale === 'en')
		return total === 1 ? '1 new invoice to review' : `${total} new invoices to review`;
	if (total === 1) return 'O factură nouă de revizuit';
	const separator = total % 100 >= 20 || total % 100 === 0 ? ' de ' : ' ';
	return `${total}${separator}facturi noi de revizuit`;
}
