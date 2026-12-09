import { and, eq, exists, isNotNull, isNull, lte, or } from 'drizzle-orm';

import type { getAnafConfig } from './config.js';
import type { InvoiceScope } from './invoice-storage.js';
import type { AnafRequest } from './storage.js';

import { user } from '../db/auth.generated.js';
import { anafEntity, anafEntityPendingInvoice } from '../db/entity.schema.js';
import { getDb } from '../db/index.js';
import { AnafApiError, anafDownloadId, invoiceDirection, listMessagePage } from './client.js';
import { batchFailure, importVerifiedInvoice, invoiceBatchLimit } from './invoice-import.js';
import { importedMessageIds } from './invoice-storage.js';
import { createAnafRequest } from './storage.js';

const day = 86_400_000;
const retention = 60 * day;
const clockMargin = 30_000;
const leaseDuration = 60_000;
const runBudget = 23_000;

type Config = NonNullable<ReturnType<typeof getAnafConfig>>;
type Database = ReturnType<typeof getDb>;
type Entity = typeof anafEntity.$inferSelect;
type Scan = { from: number; page: number; to: number };

export async function startEntitySync(
	binding: D1Database,
	files: R2Bucket,
	id: string,
	config: Config
) {
	const db = getDb(binding);
	const started = Date.now();
	const runId = crypto.randomUUID();
	const scope = and(eq(anafEntity.id, id), eq(anafEntity.environment, config.environment));
	const approvedOwner = db
		.select({ id: user.id })
		.from(user)
		.where(
			and(
				eq(user.id, anafEntity.connectionUserId),
				eq(user.role, 'admin'),
				isNotNull(user.approvedAt),
				or(isNull(user.banned), eq(user.banned, false))
			)
		);
	const [entity] = await db
		.update(anafEntity)
		.set({ runId, runUntil: started + leaseDuration, syncError: null })
		.where(
			and(
				scope,
				exists(approvedOwner),
				or(isNull(anafEntity.runUntil), lte(anafEntity.runUntil, started))
			)
		)
		.returning();
	if (entity?.connectionUserId) {
		return {
			completion: sync(binding, files, entity, runId, config, started),
			status: 'started'
		} as const;
	}
	const [current] = await db
		.select({ runUntil: anafEntity.runUntil })
		.from(anafEntity)
		.where(scope)
		.limit(1);
	if (!current) return { status: 'missing' } as const;
	if (current.runUntil && current.runUntil > started) return { status: 'busy' } as const;
	return { status: 'connection_required' } as const;
}

function beginScan(entity: Entity, started: number): Scan {
	const oldest = started - retention;
	if (
		entity.scanFrom !== null &&
		entity.scanFrom >= oldest &&
		entity.scanPage !== null &&
		entity.scanTo !== null
	) {
		return { from: entity.scanFrom, page: entity.scanPage, to: entity.scanTo };
	}
	const start = oldest + clockMargin;
	return {
		from: entity.lastScannedAt === null ? start : Math.max(start, entity.lastScannedAt - day),
		page: 1,
		to: started - 5_000
	};
}

async function processPending(
	db: Database,
	binding: D1Database,
	files: R2Bucket,
	scope: InvoiceScope,
	request: AnafRequest,
	until: number
) {
	const pending = await db
		.select()
		.from(anafEntityPendingInvoice)
		.where(eq(anafEntityPendingInvoice.entityId, scope.entityId))
		.orderBy(anafEntityPendingInvoice.attempts, anafEntityPendingInvoice.messageId)
		.limit(invoiceBatchLimit);
	const imported = await importedMessageIds(
		binding,
		scope.entityId,
		pending.map((entry) => entry.messageId)
	);
	let failure;
	for (const entry of pending) {
		if (Date.now() >= until) break;
		const id = entry.messageId;
		const item = and(
			eq(anafEntityPendingInvoice.entityId, scope.entityId),
			eq(anafEntityPendingInvoice.messageId, id)
		);
		try {
			if (!imported.has(id)) {
				await importVerifiedInvoice(
					binding,
					files,
					scope,
					request,
					id,
					entry.direction,
					remaining(until)
				);
			}
			await db.delete(anafEntityPendingInvoice).where(item);
		} catch (error) {
			const reason = batchFailure(error);
			await db
				.update(anafEntityPendingInvoice)
				.set({ attempts: entry.attempts + 1 })
				.where(item);
			failure ??= reason;
			if (
				reason === 'forbidden' ||
				reason === 'token_rejected' ||
				reason === 'rate_limit' ||
				reason === 'unavailable'
			) {
				return { failure: reason, hadWork: true };
			}
		}
	}
	return { failure, hadWork: pending.length > 0 };
}

function remaining(until: number) {
	return Math.max(1, Math.min(15_000, until - Date.now()));
}

async function scanPage(
	db: Database,
	binding: D1Database,
	scope: InvoiceScope,
	request: AnafRequest,
	{ from, page, to }: Scan,
	runId: string,
	until: number
) {
	const { hasMore, messages } = await request((token) =>
		listMessagePage(token, scope.environment, scope.cif, from, to, page, remaining(until))
	);
	const eligible = messages.flatMap(({ id, tip }) => {
		const direction = invoiceDirection(tip);
		return direction && anafDownloadId.safeParse(id).success
			? [{ direction, entityId: scope.entityId, messageId: id }]
			: [];
	});
	const imported = await importedMessageIds(
		binding,
		scope.entityId,
		eligible.map((entry) => entry.messageId)
	);
	const newEntries = eligible.filter((entry) => !imported.has(entry.messageId));
	const inserts = [];
	for (let index = 0; index < newEntries.length; index += 24) {
		inserts.push(
			db
				.insert(anafEntityPendingInvoice)
				.values(newEntries.slice(index, index + 24))
				.onConflictDoNothing()
		);
	}
	const progress = hasMore
		? { scanFrom: from, scanPage: page + 1, scanTo: to }
		: { lastScannedAt: to, scanFrom: null, scanPage: null, scanTo: null };
	const update = db
		.update(anafEntity)
		.set(progress)
		.where(and(eq(anafEntity.id, scope.entityId), eq(anafEntity.runId, runId)));
	await db.batch([update, ...inserts]);
	return hasMore ? { from, page: page + 1, to } : undefined;
}

async function sync(
	binding: D1Database,
	files: R2Bucket,
	entity: Entity,
	runId: string,
	config: Config,
	started: number
) {
	const db = getDb(binding);
	const active = and(eq(anafEntity.id, entity.id), eq(anafEntity.runId, runId));
	const until = started + runBudget;
	let syncError = null;
	try {
		if (!entity.connectionUserId) throw new AnafApiError('token_rejected');
		const scope = {
			cif: entity.cif,
			entityId: entity.id,
			environment: entity.environment,
			userId: entity.connectionUserId
		};
		const request = createAnafRequest(binding, scope.userId, config);
		let cursor: Scan | undefined = beginScan(entity, started);
		while (cursor && Date.now() < until) {
			cursor = await scanPage(db, binding, scope, request, cursor, runId, until);
		}
		while (Date.now() < until) {
			const { failure, hadWork } = await processPending(db, binding, files, scope, request, until);
			if (failure) syncError = failure;
			if (failure || !hadWork) break;
		}
	} catch (error) {
		syncError = batchFailure(error);
	} finally {
		await db.update(anafEntity).set({ runId: null, runUntil: null, syncError }).where(active);
	}
}
