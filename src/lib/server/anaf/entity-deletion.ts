import { and, eq, exists, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';

import type { Database } from '../db/database.js';

import { isAdmin } from '../auth/approval.js';
import { user } from '../db/auth.generated.js';
import { anafEntity } from '../db/entity.schema.js';
import { invoice, invoiceReceipt } from '../db/invoice.schema.js';

const batchSize = 50;

export async function beginEntityDeletion(db: Database, viewer: App.Locals['user'], id: string) {
	if (!viewer || !isAdmin(viewer)) return 'forbidden';
	const authorized = db
		.select({ id: user.id })
		.from(user)
		.where(
			and(
				eq(user.id, viewer.id),
				eq(user.role, 'admin'),
				isNotNull(user.approvedAt),
				or(isNull(user.banned), eq(user.banned, false))
			)
		);
	const now = Date.now();
	const [entity] = await db
		.update(anafEntity)
		.set({ deletingAt: now })
		.where(
			and(
				eq(anafEntity.id, id),
				exists(authorized),
				or(isNull(anafEntity.runUntil), lte(anafEntity.runUntil, now))
			)
		)
		.returning({ id: anafEntity.id });
	if (entity) return 'started';
	if (!(await authorized).length) return 'forbidden';
	const [existing] = await db
		.select({ id: anafEntity.id })
		.from(anafEntity)
		.where(eq(anafEntity.id, id));
	return existing ? 'busy' : 'missing';
}

export async function finishEntityDeletions(db: Database, files: R2Bucket) {
	const pending = await db
		.select({ id: anafEntity.id })
		.from(anafEntity)
		.where(isNotNull(anafEntity.deletingAt))
		.orderBy(anafEntity.deletingAt)
		.limit(batchSize);
	let entities = 0;
	let invoices = 0;
	let failed = 0;
	const until = Date.now() + 60_000;
	for (const { id } of pending) {
		if (Date.now() >= until) break;
		try {
			const result = await purgeEntity(db, files, id, Math.min(20_000, until - Date.now()));
			invoices += result.invoices;
			if (result.completed) entities++;
		} catch {
			failed++;
		}
	}
	return { entities, failed, invoices };
}

export async function purgeEntity(db: Database, files: R2Bucket, id: string, budgetMs = 20_000) {
	const deleting = db
		.select({ id: anafEntity.id })
		.from(anafEntity)
		.where(and(eq(anafEntity.id, id), isNotNull(anafEntity.deletingAt)));
	const until = Date.now() + budgetMs;
	let removed = 0;
	while (Date.now() < until) {
		const rows = await db
			.select({ archiveKey: invoice.archiveKey, id: invoice.id })
			.from(invoice)
			.where(and(eq(invoice.entityId, id), exists(deleting)))
			.limit(batchSize);
		if (!rows.length) break;
		await files.delete(rows.map((row) => row.archiveKey));
		const deleted = await db
			.delete(invoice)
			.where(
				and(
					eq(invoice.entityId, id),
					inArray(
						invoice.id,
						rows.map((row) => row.id)
					),
					exists(deleting)
				)
			)
			.returning({ id: invoice.id });
		removed += deleted.length;
	}
	while (Date.now() < until) {
		const rows = await db
			.select({ archiveKey: invoiceReceipt.archiveKey, id: invoiceReceipt.invoiceId })
			.from(invoiceReceipt)
			.where(
				and(eq(invoiceReceipt.entityId, id), isNotNull(invoiceReceipt.archiveKey), exists(deleting))
			)
			.limit(batchSize);
		if (!rows.length) {
			const [, deleted] = await db.batch([
				db
					.delete(invoiceReceipt)
					.where(
						and(
							eq(invoiceReceipt.entityId, id),
							isNull(invoiceReceipt.archiveKey),
							exists(deleting)
						)
					),
				db
					.delete(anafEntity)
					.where(and(eq(anafEntity.id, id), isNotNull(anafEntity.deletingAt)))
					.returning({ id: anafEntity.id })
			]);
			return { completed: deleted.length > 0, invoices: removed };
		}
		await files.delete(rows.flatMap(({ archiveKey }) => (archiveKey ? [archiveKey] : [])));
		await db.delete(invoiceReceipt).where(
			and(
				eq(invoiceReceipt.entityId, id),
				inArray(
					invoiceReceipt.invoiceId,
					rows.map((row) => row.id)
				),
				exists(deleting)
			)
		);
	}
	return { completed: false, invoices: removed };
}
