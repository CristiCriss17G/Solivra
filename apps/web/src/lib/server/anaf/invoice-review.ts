import { and, eq, exists, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';

import type { Database } from '../db/database.js';

import { isApproved } from '../auth/access.js';
import { user } from '../db/auth.generated.js';
import { anafEntity } from '../db/entity.schema.js';
import { getDb } from '../db/index.js';
import { invoice, invoiceReceipt } from '../db/invoice.schema.js';
import { discardInvoices } from './invoice-disposal.js';
import { liveInvoiceEntity, pendingInvoice } from './invoice-storage.js';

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
	const actor = approvedActor(db, viewer.id);
	const scope = and(eq(invoice.id, id), liveInvoiceEntity(db), pendingInvoice(now), exists(actor));
	if (decision === 'accepted') {
		const [updated] = await db
			.update(invoice)
			.set({ acceptedAt: now, expiresAt: null })
			.where(scope)
			.returning({ id: invoice.id });
		if (updated) return decision;
	} else {
		const candidates = db.select({ id: invoice.id }).from(invoice).where(scope).limit(1);
		if ((await discardInvoices(db, candidates, decision)).length) return decision;
	}
	if (!(await actor).length) return 'forbidden';
	return (await getInvoiceDisposition(binding, viewer, id)) ?? 'missing';
}

export async function decideInvoices(
	binding: D1Database,
	viewer: App.Locals['user'],
	ids: string[],
	decision: 'accepted' | 'rejected'
) {
	if (!viewer || !isApproved(viewer)) return;
	const db = getDb(binding);
	const actor = approvedActor(db, viewer.id);
	if (!(await actor).length) return;
	const now = Date.now();
	// Pass the selection as one SQLite parameter, including when the filtered list exceeds D1's bound-variable limit.
	const scope = and(
		inArray(invoice.id, sql`(select value from json_each(${JSON.stringify(ids)}))`),
		liveInvoiceEntity(db),
		pendingInvoice(now),
		exists(actor)
	);
	if (decision === 'rejected') {
		return (
			await discardInvoices(db, db.select({ id: invoice.id }).from(invoice).where(scope), decision)
		).length;
	}
	const changed = await db
		.update(invoice)
		.set({ acceptedAt: now, expiresAt: null })
		.where(scope)
		.returning({ id: invoice.id });
	return changed.length;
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
		.innerJoin(anafEntity, eq(anafEntity.id, invoiceReceipt.entityId))
		.leftJoin(invoice, eq(invoice.id, invoiceReceipt.invoiceId))
		.where(and(eq(invoiceReceipt.invoiceId, id), isNull(anafEntity.deletingAt)))
		.limit(1);
	if (record?.discarded) return record.discarded;
	if (typeof record?.acceptedAt === 'number') return 'accepted';
	if (typeof record?.expiresAt === 'number' && record.expiresAt <= Date.now()) return 'expired';
}

function approvedActor(db: Database, id: string) {
	return db
		.select({ id: user.id })
		.from(user)
		.where(
			and(
				eq(user.id, id),
				isNotNull(user.approvedAt),
				or(isNull(user.banned), eq(user.banned, false))
			)
		);
}
