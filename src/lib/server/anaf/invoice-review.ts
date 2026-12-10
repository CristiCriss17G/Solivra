import { and, eq, exists, isNotNull, isNull, or } from 'drizzle-orm';

import { isApproved } from '../auth/access.js';
import { user } from '../db/auth.generated.js';
import { getDb } from '../db/index.js';
import { invoice, invoiceReceipt } from '../db/invoice.schema.js';
import { discardInvoices } from './invoice-disposal.js';
import { pendingInvoice } from './invoice-storage.js';

type Disposition = 'accepted' | 'expired' | 'rejected';

export async function decideInvoice(
	binding: D1Database,
	viewer: App.Locals['user'],
	id: string,
	decision: 'accepted' | 'rejected'
): Promise<'forbidden' | 'missing' | Disposition> {
	if (!viewer || !isApproved(viewer)) return 'forbidden';
	const db = getDb(binding);
	const now = Date.now();
	const actor = db
		.select({ id: user.id })
		.from(user)
		.where(
			and(
				eq(user.id, viewer.id),
				isNotNull(user.approvedAt),
				or(isNull(user.banned), eq(user.banned, false))
			)
		);
	const scope = and(
		eq(invoice.id, id),
		isNotNull(invoice.entityId),
		pendingInvoice(now),
		exists(actor)
	);
	if (decision === 'accepted') {
		const [updated] = await db
			.update(invoice)
			.set({ acceptedAt: now, expiresAt: null })
			.where(scope)
			.returning({ id: invoice.id });
		if (updated) return decision;
	} else {
		const candidates = db.select({ id: invoice.id }).from(invoice).where(scope).limit(1);
		if (await discardInvoices(db, candidates, decision)) return decision;
	}
	if (!(await actor).length) return 'forbidden';
	return (await getInvoiceDisposition(binding, viewer, id)) ?? 'missing';
}

export async function getInvoiceDisposition(
	binding: D1Database,
	viewer: App.Locals['user'],
	id: string
): Promise<Disposition | undefined> {
	if (!isApproved(viewer)) return;
	const [record] = await getDb(binding)
		.select({
			acceptedAt: invoice.acceptedAt,
			discarded: invoiceReceipt.discarded,
			expiresAt: invoice.expiresAt
		})
		.from(invoiceReceipt)
		.leftJoin(invoice, eq(invoice.id, invoiceReceipt.invoiceId))
		.where(eq(invoiceReceipt.invoiceId, id))
		.limit(1);
	if (record?.discarded) return record.discarded;
	if (typeof record?.acceptedAt === 'number') return 'accepted';
	if (typeof record?.expiresAt === 'number' && record.expiresAt <= Date.now()) return 'expired';
}
