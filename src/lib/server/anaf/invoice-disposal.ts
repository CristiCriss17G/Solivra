import type { DrizzleD1Database } from 'drizzle-orm/d1';

import { and, eq, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';

import { invoice, invoiceReceipt } from '../db/invoice.schema.js';
import { liveInvoiceEntity } from './invoice-storage.js';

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
		.returning({ entityId: invoiceReceipt.entityId });
	const discardedIds = db
		.select({ id: invoiceReceipt.invoiceId })
		.from(invoiceReceipt)
		.where(isNotNull(invoiceReceipt.archiveKey));
	const remove = db
		.delete(invoice)
		.where(and(isNull(invoice.acceptedAt), inArray(invoice.id, discardedIds)));
	const [marked] = await db.batch([mark, remove]);
	return marked;
}

export async function expireInvoices(db: Database, files: R2Bucket) {
	const cutoff = Date.now();
	let expired = 0;
	const entities = new Set<string>();
	let discarded: number;
	do {
		const rows = await discardInvoices(db, expiredInvoices(db, cutoff), 'expired');
		discarded = rows.length;
		for (const { entityId } of rows) entities.add(entityId);
		expired += discarded;
	} while (discarded === cleanupBatchSize);

	return { entities: entities.size, expired, removed: await purgeDiscardedArchives(db, files) };
}

export async function purgeDiscardedArchives(db: Database, files: R2Bucket, ids?: string[]) {
	let total = 0;
	let removed: number;
	do {
		removed = await removeDiscardedArchives(db, files, ids);
		total += removed;
	} while (removed === cleanupBatchSize);
	return total;
}

export async function removeDiscardedArchives(
	db: Database,
	files: R2Bucket,
	target?: string | string[]
) {
	const rows = await db
		.select({ archiveKey: invoiceReceipt.archiveKey, id: invoiceReceipt.invoiceId })
		.from(invoiceReceipt)
		.where(
			and(
				isNotNull(invoiceReceipt.archiveKey),
				target
					? inArray(
							invoiceReceipt.invoiceId,
							sql`(select value from json_each(${JSON.stringify([target].flat())}))`
						)
					: undefined
			)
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
		.where(and(liveInvoiceEntity(db), isNull(invoice.acceptedAt), lte(invoice.expiresAt, now)))
		.orderBy(invoice.expiresAt)
		.limit(cleanupBatchSize);
}
