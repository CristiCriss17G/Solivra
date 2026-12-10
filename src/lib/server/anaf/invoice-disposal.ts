import type { DrizzleD1Database } from 'drizzle-orm/d1';

import { and, eq, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';

import { invoice, invoiceReceipt } from '../db/invoice.schema.js';

const cleanupBatchSize = 50;

type CandidateInvoices = ReturnType<typeof expiredInvoices>;
type Database = Pick<DrizzleD1Database, 'batch' | 'delete' | 'select' | 'update'>;

export async function discardInvoices(
	db: Database,
	candidates: CandidateInvoices,
	discarded: 'expired' | 'rejected'
) {
	const archiveKey = db
		.select({ key: invoice.archiveKey })
		.from(invoice)
		.where(eq(invoice.id, invoiceReceipt.invoiceId));
	const mark = db
		.update(invoiceReceipt)
		.set({ archiveKey: sql<string>`(${archiveKey})`, discarded })
		.where(and(isNull(invoiceReceipt.discarded), inArray(invoiceReceipt.invoiceId, candidates)))
		.returning({ id: invoiceReceipt.invoiceId });
	const discardedIds = db
		.select({ id: invoiceReceipt.invoiceId })
		.from(invoiceReceipt)
		.where(isNotNull(invoiceReceipt.archiveKey));
	const remove = db
		.delete(invoice)
		.where(and(isNull(invoice.acceptedAt), inArray(invoice.id, discardedIds)));
	const [marked] = await db.batch([mark, remove]);
	return marked.length;
}

export async function expireInvoices(db: Database, files: R2Bucket) {
	const cutoff = Date.now();
	let discarded: number;
	do {
		discarded = await discardInvoices(db, expiredInvoices(db, cutoff), 'expired');
	} while (discarded === cleanupBatchSize);

	let removed: number;
	do {
		removed = await removeDiscardedArchives(db, files);
	} while (removed === cleanupBatchSize);
}

export async function removeDiscardedArchives(db: Database, files: R2Bucket, id?: string) {
	const rows = await db
		.select({ archiveKey: invoiceReceipt.archiveKey, id: invoiceReceipt.invoiceId })
		.from(invoiceReceipt)
		.where(
			and(isNotNull(invoiceReceipt.archiveKey), id ? eq(invoiceReceipt.invoiceId, id) : undefined)
		)
		.orderBy(invoiceReceipt.invoiceId)
		.limit(cleanupBatchSize);
	const keys = rows.flatMap(({ archiveKey }) => (archiveKey ? [archiveKey] : []));
	if (keys.length === 0) return 0;
	await files.delete(keys);
	await db
		.update(invoiceReceipt)
		.set({ archiveKey: null })
		.where(
			inArray(
				invoiceReceipt.invoiceId,
				rows.map((row) => row.id)
			)
		);
	return keys.length;
}

function expiredInvoices(db: Database, now: number) {
	return db
		.select({ id: invoice.id })
		.from(invoice)
		.where(
			and(isNotNull(invoice.entityId), isNull(invoice.acceptedAt), lte(invoice.expiresAt, now))
		)
		.orderBy(invoice.expiresAt)
		.limit(cleanupBatchSize);
}
