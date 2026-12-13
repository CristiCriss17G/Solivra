import { and, desc, eq, gte, isNotNull, lt, lte, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '../db/database.js';
import type { IntegrationPrincipal } from './access.js';

import { collectInvoiceArchive, parseInvoiceArchive } from '../anaf/invoice-archive.js';
import { anafEntity } from '../db/entity.schema.js';
import { invoice, invoiceItem } from '../db/invoice.schema.js';
import { integrationEntities } from './access.js';

const direction = z.enum(['received', 'sent']);
const nullableText = z.string().nullable();
const cursorParts = z.tuple([z.iso.date(), z.uuidv7()]);

export const entityListSchema = z.object({
	entities: z.array(
		z.object({
			cif: z.string(),
			environment: z.enum(['prod', 'test']),
			id: z.uuidv7(),
			name: z.string()
		})
	)
});

export const invoiceQuery = z
	.strictObject({
		cursor: z
			.string()
			.length(47)
			.refine((value) => cursorParts.safeParse(value.split(':')).success)
			.optional(),
		dateFrom: z.iso.date().optional(),
		dateTo: z.iso.date().optional(),
		direction: direction.optional(),
		entityId: z.uuidv7().optional(),
		limit: z.number().int().min(1).max(100).optional()
	})
	.refine(({ dateFrom, dateTo }) => !dateFrom || !dateTo || dateFrom <= dateTo, {
		message: 'dateFrom must be on or before dateTo'
	});

const summarySchema = z.object({
	currency: z.string(),
	customerCif: nullableText,
	customerName: nullableText,
	direction,
	entityId: z.uuidv7(),
	id: z.uuidv7(),
	issueDate: z.iso.date(),
	number: z.string(),
	supplierCif: nullableText,
	supplierName: nullableText,
	total: z.string()
});

const lineSchema = z.object({
	description: nullableText,
	lineId: nullableText,
	name: nullableText,
	netAmount: nullableText,
	position: z.number().int(),
	priceBaseQuantity: nullableText,
	quantity: nullableText,
	sellerCode: nullableText,
	unit: nullableText,
	unitPrice: nullableText,
	vatRate: nullableText
});

export const invoiceListSchema = z.object({
	invoices: z.array(summarySchema),
	nextCursor: nullableText
});
export const invoiceDetailSchema = z.object({
	invoice: summarySchema,
	items: z.array(lineSchema),
	itemsAvailable: z.boolean()
});

const summary = {
	currency: invoice.currency,
	customerCif: invoice.customerCif,
	customerName: invoice.customerName,
	direction: invoice.direction,
	// D1 batch results are keyed by SQL column name. Keep the two IDs distinct.
	entityId: sql<string>`${anafEntity.id}`.as('solivra_entity_id'),
	id: invoice.id,
	issueDate: invoice.issueDate,
	number: invoice.number,
	supplierCif: invoice.supplierCif,
	supplierName: invoice.supplierName,
	total: invoice.total
};

const line = {
	description: invoiceItem.description,
	lineId: invoiceItem.lineId,
	name: invoiceItem.name,
	netAmount: invoiceItem.netAmount,
	position: invoiceItem.position,
	priceBaseQuantity: invoiceItem.priceBaseQuantity,
	quantity: invoiceItem.quantity,
	sellerCode: invoiceItem.sellerCode,
	unit: invoiceItem.unit,
	unitPrice: invoiceItem.unitPrice,
	vatRate: invoiceItem.vatRate
};

export async function getIntegrationInvoice(
	db: Database,
	files: Pick<R2Bucket, 'get'>,
	principal: IntegrationPrincipal,
	id: string
) {
	const visible = and(eq(invoice.id, id), archivedInvoices(db, principal));
	const [[record], items] = await db.batch([
		db
			.select({ ...summary, archiveKey: invoice.archiveKey, itemCount: invoice.itemCount })
			.from(invoice)
			.innerJoin(anafEntity, eq(anafEntity.id, invoice.entityId))
			.where(visible)
			.limit(1),
		db
			.select(line)
			.from(invoiceItem)
			.innerJoin(invoice, eq(invoice.id, invoiceItem.invoiceId))
			.innerJoin(anafEntity, eq(anafEntity.id, invoice.entityId))
			.where(visible)
			.orderBy(invoiceItem.position)
	]);
	if (!record) return;
	const { archiveKey, itemCount, ...result } = record;
	if (itemCount !== null) return { invoice: result, items, itemsAvailable: true };
	const legacyItems = await readLegacyItems(files, archiveKey);
	return { invoice: result, items: legacyItems ?? [], itemsAvailable: legacyItems !== undefined };
}

export async function listIntegrationEntities(db: Database, principal: IntegrationPrincipal) {
	return {
		entities: await db
			.select({
				cif: anafEntity.cif,
				environment: anafEntity.environment,
				id: anafEntity.id,
				name: anafEntity.name
			})
			.from(anafEntity)
			.where(integrationEntities(db, principal))
			.orderBy(anafEntity.name, anafEntity.id)
	};
}

export async function listIntegrationInvoices(
	db: Database,
	principal: IntegrationPrincipal,
	query: z.infer<typeof invoiceQuery>
) {
	const { cursor, dateFrom, dateTo, direction, entityId, limit = 50 } = query;
	const position = cursor ? cursorParts.parse(cursor.split(':')) : undefined;
	const rows = await db
		.select(summary)
		.from(invoice)
		.innerJoin(anafEntity, eq(anafEntity.id, invoice.entityId))
		.where(
			and(
				archivedInvoices(db, principal),
				entityId ? eq(anafEntity.id, entityId) : undefined,
				direction ? eq(invoice.direction, direction) : undefined,
				dateFrom ? gte(invoice.issueDate, dateFrom) : undefined,
				dateTo ? lte(invoice.issueDate, dateTo) : undefined,
				position
					? or(
							lt(invoice.issueDate, position[0]),
							and(eq(invoice.issueDate, position[0]), lt(invoice.id, position[1]))
						)
					: undefined
			)
		)
		.orderBy(desc(invoice.issueDate), desc(invoice.id))
		.limit(limit + 1);
	const invoices = rows.slice(0, limit);
	const last = invoices.at(-1);
	return {
		invoices,
		nextCursor: rows.length > limit && last ? `${last.issueDate}:${last.id}` : null
	};
}

function archivedInvoices(db: Database, principal: IntegrationPrincipal) {
	return and(isNotNull(invoice.acceptedAt), integrationEntities(db, principal));
}

async function readLegacyItems(files: Pick<R2Bucket, 'get'>, key: string) {
	try {
		const archive = await files.get(key);
		if (!archive) return;
		return parseInvoiceArchive(await collectInvoiceArchive(archive.body)).document.items;
	} catch {
		console.warn('Invoice integration could not read archived line items');
	}
}
