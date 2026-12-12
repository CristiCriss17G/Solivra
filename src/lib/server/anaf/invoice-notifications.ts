import { and, count, eq, gt, lte, max } from 'drizzle-orm';

import type { Database } from '../db/database.js';

import { invoice } from '../db/invoice.schema.js';
import { pushInvoiceEvent } from '../db/push.schema.js';
import { liveInvoiceEntity, pendingInvoice } from './invoice-storage.js';

export function invoiceCount(total: number, locale: 'en' | 'ro') {
	if (locale === 'en')
		return total === 1 ? '1 new invoice to review' : `${total} new invoices to review`;
	if (total === 1) return 'O factură nouă de revizuit';
	const separator = total % 100 >= 20 || total % 100 === 0 ? ' de ' : ' ';
	return `${total}${separator}facturi noi de revizuit`;
}

export async function newestInvoiceEvent(db: Database) {
	const [{ newest }] = await db
		.select({ newest: max(pushInvoiceEvent.sequence) })
		.from(pushInvoiceEvent);
	return newest;
}

export async function pendingInvoiceEventCount(db: Database, after: number, through: number) {
	const [{ total }] = await db
		.select({ total: count() })
		.from(pushInvoiceEvent)
		.innerJoin(invoice, eq(invoice.id, pushInvoiceEvent.invoiceId))
		.where(
			and(
				gt(pushInvoiceEvent.sequence, after),
				lte(pushInvoiceEvent.sequence, through),
				pendingInvoice(Date.now()),
				liveInvoiceEntity(db)
			)
		);
	return total;
}
