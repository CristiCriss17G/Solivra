import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { createHash } from 'node:crypto';

import type { parseInvoiceArchive } from './invoice-archive.js';

import { createDb } from '../db/index.js';
import { invoice, invoiceItem } from '../db/invoice.schema.js';

export type InvoiceScope = Omit<InvoiceSource, 'messageId'>;
export type InvoiceSource = Pick<Invoice, 'cif' | 'environment' | 'messageId' | 'userId'>;
type Invoice = typeof invoice.$inferSelect;
type InvoiceFilters = Partial<Pick<Invoice, 'cif' | 'direction'>>;
type InvoiceItems = ReturnType<typeof parseInvoiceArchive>['document']['items'];

const summary = {
	cif: invoice.cif,
	currency: invoice.currency,
	customerCif: invoice.customerCif,
	customerName: invoice.customerName,
	direction: invoice.direction,
	environment: invoice.environment,
	id: invoice.id,
	issueDate: invoice.issueDate,
	itemCount: invoice.itemCount,
	number: invoice.number,
	supplierCif: invoice.supplierCif,
	supplierName: invoice.supplierName,
	total: invoice.total
};

export async function findImportedInvoice(binding: D1Database, source: InvoiceSource) {
	const [existing] = await createDb(binding, { logQueries: false })
		.select({ id: invoice.id })
		.from(invoice)
		.where(and(invoiceScope(source), eq(invoice.messageId, source.messageId)))
		.limit(1);
	return existing;
}

export async function getImportedInvoice(binding: D1Database, userId: string, id: string) {
	const [record] = await createDb(binding, { logQueries: false })
		.select(summary)
		.from(invoice)
		.where(and(eq(invoice.userId, userId), eq(invoice.id, id)))
		.limit(1);
	return record;
}

export function getInvoiceItems(binding: D1Database, id: string) {
	return createDb(binding, { logQueries: false })
		.select()
		.from(invoiceItem)
		.where(eq(invoiceItem.invoiceId, id))
		.orderBy(invoiceItem.position);
}

export async function getSavedArchive(binding: D1Database, userId: string, id: string) {
	const [record] = await createDb(binding, { logQueries: false })
		.select({
			archiveKey: invoice.archiveKey,
			environment: invoice.environment,
			itemCount: invoice.itemCount,
			messageId: invoice.messageId
		})
		.from(invoice)
		.where(and(eq(invoice.userId, userId), eq(invoice.id, id)))
		.limit(1);
	return record;
}

export async function importedMessageIds(binding: D1Database, source: InvoiceScope, ids: string[]) {
	const db = createDb(binding, { logQueries: false });
	// Leave room for the three account and ANAF scope parameters in D1's 100-parameter limit.
	const [first, ...rest] = chunks(ids, 90).map((part) =>
		db
			.select({ id: invoice.messageId })
			.from(invoice)
			.where(and(invoiceScope(source), inArray(invoice.messageId, part)))
	);
	if (!first) return new Set<string>();
	const rows = await db.batch([first, ...rest]);
	return new Set(rows.flat().map(({ id }) => id));
}

export function listImportedInvoices(
	binding: D1Database,
	userId: string,
	{ cif, direction }: InvoiceFilters
) {
	return createDb(binding, { logQueries: false })
		.select(summary)
		.from(invoice)
		.where(
			and(
				eq(invoice.userId, userId),
				cif ? eq(invoice.cif, cif) : undefined,
				direction ? eq(invoice.direction, direction) : undefined
			)
		)
		.orderBy(desc(invoice.issueDate), invoice.id);
}

export async function saveInvoice(
	binding: D1Database,
	files: R2Bucket,
	source: InvoiceSource,
	direction: Invoice['direction'],
	{
		bytes,
		document
	}: {
		bytes: Uint8Array<ArrayBuffer>;
		document: ReturnType<typeof parseInvoiceArchive>['document'];
	}
) {
	const { cif, environment, messageId, userId } = source;
	const sourceHash = createHash('sha256')
		.update(JSON.stringify([userId, environment, cif, messageId]))
		.digest('hex');
	const archiveHash = createHash('sha256').update(bytes).digest('hex');
	const archiveKey = `invoices/${sourceHash}/${archiveHash}.zip`;
	await files.put(archiveKey, bytes, {
		httpMetadata: { contentType: 'application/zip' },
		onlyIf: { etagDoesNotMatch: '*' }
	});
	const { currency, customer, issueDate, items, number, supplier, total } = document;
	const id = crypto.randomUUID();
	const db = createDb(binding, { logQueries: false });
	const insert = db.insert(invoice).values({
		...source,
		archiveKey,
		currency,
		customerCif: customer.cif,
		customerName: customer.name,
		direction,
		id,
		issueDate,
		itemCount: items.length,
		number,
		supplierCif: supplier.cif,
		supplierName: supplier.name,
		total
	});
	try {
		await db.batch([insert, ...itemInserts(db, id, items)]);
		return true;
	} catch (error) {
		// A parallel import can win the source key between the lookup and this transaction.
		if (await findImportedInvoice(binding, source)) return false;
		throw error;
	}
}

export async function saveInvoiceItems(
	binding: D1Database,
	userId: string,
	id: string,
	items: InvoiceItems
) {
	const db = createDb(binding, { logQueries: false });
	const update = db
		.update(invoice)
		.set({ itemCount: items.length })
		.where(and(eq(invoice.userId, userId), eq(invoice.id, id), isNull(invoice.itemCount)));
	const inserts = itemInserts(db, id, items);
	await db.batch([update, ...inserts]);
}

function chunks<T>(values: T[], size: number) {
	const result: T[][] = [];
	for (let index = 0; index < values.length; index += size)
		result.push(values.slice(index, index + size));
	return result;
}

function invoiceScope({ cif, environment, userId }: InvoiceScope) {
	return and(
		eq(invoice.userId, userId),
		eq(invoice.environment, environment),
		eq(invoice.cif, cif)
	);
}

function itemInserts(db: ReturnType<typeof createDb>, id: string, items: InvoiceItems) {
	// Twelve bound columns per item keep eight rows under D1's 100-parameter limit.
	return chunks(items, 8).map((part) =>
		db
			.insert(invoiceItem)
			.values(part.map((item) => ({ ...item, invoiceId: id })))
			.onConflictDoNothing({ target: [invoiceItem.invoiceId, invoiceItem.position] })
	);
}
