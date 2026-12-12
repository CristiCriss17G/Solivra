import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';

import type { Database } from '../db/database.js';
import type { parseInvoiceArchive } from './invoice-archive.js';

import { isApproved } from '../auth/approval.js';
import { anafEntity } from '../db/entity.schema.js';
import { invoice, invoiceItem, invoiceReceipt } from '../db/invoice.schema.js';
import { pushInvoiceEvent } from '../db/push.schema.js';

export const invoiceReviewDuration = 60 * 86_400_000;

export type InvoiceScope = Omit<InvoiceSource, 'messageId'>;
export type InvoiceSource = Pick<Invoice, 'cif' | 'environment' | 'messageId' | 'userId'> & {
	entityId: string;
};
type Invoice = typeof invoice.$inferSelect;
type InvoiceFilters = Partial<Pick<Invoice, 'cif' | 'direction' | 'environment'>> & {
	entityId?: string;
	month?: string;
	view: 'archive' | 'review';
	year?: string;
};
type InvoiceItems = ReturnType<typeof parseInvoiceArchive>['document']['items'];

const summary = {
	acceptedAt: invoice.acceptedAt,
	cif: invoice.cif,
	currency: invoice.currency,
	customerCif: invoice.customerCif,
	customerName: invoice.customerName,
	direction: invoice.direction,
	entityId: invoice.entityId,
	environment: invoice.environment,
	expiresAt: invoice.expiresAt,
	id: invoice.id,
	issueDate: invoice.issueDate,
	itemCount: invoice.itemCount,
	number: invoice.number,
	supplierCif: invoice.supplierCif,
	supplierName: invoice.supplierName,
	total: invoice.total
};

export async function findImportedInvoice(db: Database, source: InvoiceSource) {
	const [existing] = await db
		.select({ id: invoiceReceipt.invoiceId })
		.from(invoiceReceipt)
		.where(
			and(
				eq(invoiceReceipt.entityId, source.entityId),
				eq(invoiceReceipt.messageId, source.messageId)
			)
		)
		.limit(1);
	return existing;
}

export async function getImportedInvoice(db: Database, viewer: App.Locals['user'], id: string) {
	if (!isApproved(viewer)) return;
	const [record] = await db
		.select(summary)
		.from(invoice)
		.where(and(eq(invoice.id, id), visibleInvoice(db)))
		.limit(1);
	if (!record) return;
	const items = record.itemCount === null ? [] : await getInvoiceItems(db, id);
	return { invoice: record, items };
}

export async function getSavedArchive(db: Database, viewer: App.Locals['user'], id: string) {
	if (!isApproved(viewer)) return;
	const [record] = await db
		.select({
			archiveKey: invoice.archiveKey,
			environment: invoice.environment,
			itemCount: invoice.itemCount,
			messageId: invoice.messageId
		})
		.from(invoice)
		.where(and(eq(invoice.id, id), visibleInvoice(db)))
		.limit(1);
	return record;
}

export async function importedMessageIds(db: Database, entityId: string, ids: string[]) {
	// Leave room for the entity parameter in D1's 100-parameter limit.
	const [first, ...rest] = chunks(ids, 90).map((part) =>
		db
			.select({ id: invoiceReceipt.messageId })
			.from(invoiceReceipt)
			.where(and(eq(invoiceReceipt.entityId, entityId), inArray(invoiceReceipt.messageId, part)))
	);
	if (!first) return new Set<string>();
	const rows = await db.batch([first, ...rest]);
	return new Set(rows.flat().map(({ id }) => id));
}

export function listImportedInvoices(
	db: Database,
	viewer: App.Locals['user'],
	{ cif, direction, entityId, environment, month, view, year }: InvoiceFilters
) {
	if (!isApproved(viewer)) return [];
	const start = year && `${year}-${month ?? '01'}-01`;
	const end = year && `${year}-${month ?? '12'}-31`;
	return db
		.select(summary)
		.from(invoice)
		.where(
			and(
				liveInvoiceEntity(db),
				view === 'archive' ? isNotNull(invoice.acceptedAt) : pendingInvoice(Date.now()),
				cif ? eq(invoice.cif, cif) : undefined,
				direction ? eq(invoice.direction, direction) : undefined,
				entityId ? eq(invoice.entityId, entityId) : undefined,
				environment ? eq(invoice.environment, environment) : undefined,
				start ? gte(invoice.issueDate, start) : undefined,
				end ? lte(invoice.issueDate, end) : undefined,
				!year && month ? sql`substr(${invoice.issueDate}, 6, 2) = ${month}` : undefined
			)
		)
		.orderBy(desc(invoice.issueDate), invoice.id);
}

export function liveInvoiceEntity(db: Pick<Database, 'select'>) {
	return inArray(
		invoice.entityId,
		db.select({ id: anafEntity.id }).from(anafEntity).where(isNull(anafEntity.deletingAt))
	);
}

export function pendingInvoice(now: number) {
	return and(isNull(invoice.acceptedAt), gt(invoice.expiresAt, now));
}

export async function saveInvoice(
	db: Database,
	files: R2Bucket,
	source: InvoiceSource,
	direction: Invoice['direction'],
	{
		bytes,
		document
	}: {
		bytes: Uint8Array<ArrayBuffer>;
		document: ReturnType<typeof parseInvoiceArchive>['document'];
	},
	notify = false
) {
	const id = uuidv7();
	const archiveKey = `invoices/${id}.zip`;
	await files.put(archiveKey, bytes, { httpMetadata: { contentType: 'application/zip' } });
	const { currency, customer, issueDate, items, number, supplier, total } = document;
	const receipt = db
		.insert(invoiceReceipt)
		.values({ entityId: source.entityId, invoiceId: id, messageId: source.messageId });
	const insert = db.insert(invoice).values({
		...source,
		archiveKey,
		currency,
		customerCif: customer.cif,
		customerName: customer.name,
		direction,
		expiresAt: Date.now() + invoiceReviewDuration,
		id,
		issueDate,
		itemCount: items.length,
		number,
		supplierCif: supplier.cif,
		supplierName: supplier.name,
		total
	});
	try {
		const itemsToSave = itemInserts(db, id, items);
		if (notify) {
			const event = db.insert(pushInvoiceEvent).values({ createdAt: Date.now(), invoiceId: id });
			await db.batch([receipt, insert, event, ...itemsToSave]);
		} else {
			await db.batch([receipt, insert, ...itemsToSave]);
		}
		return true;
	} catch (error) {
		const existing = await findImportedInvoice(db, source);
		if (existing?.id === id) return true;
		try {
			await files.delete(archiveKey);
		} catch {
			console.warn('Could not remove a ZIP from an unsuccessful invoice import');
		}
		if (existing) return false;
		throw error;
	}
}

export async function saveInvoiceItems(
	db: Database,
	viewer: App.Locals['user'],
	id: string,
	items: InvoiceItems
) {
	const record = await getSavedArchive(db, viewer, id);
	if (!record || record.itemCount !== null) return;
	const update = db
		.update(invoice)
		.set({ itemCount: items.length })
		.where(and(eq(invoice.id, id), isNull(invoice.itemCount), visibleInvoice(db)));
	const inserts = itemInserts(db, id, items);
	await db.batch([update, ...inserts]);
}

function chunks<T>(values: T[], size: number) {
	const result: T[][] = [];
	for (let index = 0; index < values.length; index += size)
		result.push(values.slice(index, index + size));
	return result;
}

function getInvoiceItems(db: Database, id: string) {
	return db
		.select()
		.from(invoiceItem)
		.where(eq(invoiceItem.invoiceId, id))
		.orderBy(invoiceItem.position);
}

function itemInserts(db: Database, id: string, items: InvoiceItems) {
	// Twelve bound columns per item keep eight rows under D1's 100-parameter limit.
	return chunks(items, 8).map((part) =>
		db
			.insert(invoiceItem)
			.values(part.map((item) => ({ ...item, invoiceId: id })))
			.onConflictDoNothing({ target: [invoiceItem.invoiceId, invoiceItem.position] })
	);
}

function visibleInvoice(db: Database) {
	return and(liveInvoiceEntity(db), or(isNotNull(invoice.acceptedAt), pendingInvoice(Date.now())));
}
