import { and, eq, exists, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';

import type { Database } from '../db/database.js';
import type { InvoiceScope } from './invoice-storage.js';
import type { AnafRequest } from './storage.js';
import type { AnafSyncConfig } from './sync-config.js';

import { anafConnection } from '../db/anaf.schema.js';
import { user } from '../db/auth.generated.js';
import { anafEntity, anafEntityPendingInvoice } from '../db/entity.schema.js';
import { AnafApiError, anafDownloadId, invoiceDirection, listMessagePage } from './client.js';
import { batchFailure, importVerifiedInvoice, invoiceBatchLimit } from './invoice-import.js';
import { importedMessageIds } from './invoice-storage.js';
import { createAnafRequest } from './storage.js';

const day = 86_400_000;
const retention = 60 * day;
const clockMargin = 30_000;
const leaseMargin = 37_000;
const automaticRunBudget = 60_000;
const automaticCycleBudget = 5 * 60_000;
const recentScanWindow = 15 * 60_000;
const maxCatchUpWindow = 7 * day;
const clockEndMargin = 5_000;
const runBudget = 23_000;

type Entity = typeof anafEntity.$inferSelect;
type Scan = { from: number; page: number; to: number };

export async function runScheduledSync(db: Database, files: R2Bucket, config: AnafSyncConfig) {
	const now = Date.now();
	let entities = 0;
	let entitiesWithImports = 0;
	let imported = 0;
	const candidates = await db
		.select({ id: anafEntity.id })
		.from(anafEntity)
		.where(
			and(
				eq(anafEntity.environment, config.environment),
				isNull(anafEntity.deletingAt),
				exists(approvedOwner(db, config.clientId)),
				availableLease(now),
				scanDue(now)
			)
		)
		.orderBy(anafEntity.lastScannedAt, anafEntity.id);

	for (const { id } of candidates) {
		if (Date.now() >= now + automaticCycleBudget) break;
		const result = await startEntitySync(db, files, id, config, { automatic: true });
		if (result.status !== 'started') continue;
		entities++;
		const { failure, imported: count } = await result.completion;
		imported += count;
		if (count) entitiesWithImports++;
		if (failure === 'rate_limit' || failure === 'unavailable') {
			console.warn('ANAF sync paused until the next scheduled run', { reason: failure });
			break;
		}
	}
	return { entities, entitiesWithImports, imported };
}

export async function startEntitySync(
	db: Database,
	files: R2Bucket,
	id: string,
	config: AnafSyncConfig,
	{ automatic = false }: { automatic?: boolean } = {}
) {
	const started = Date.now();
	const budget = automatic ? automaticRunBudget : runBudget;
	const runId = uuidv7();
	const scope = and(
		eq(anafEntity.id, id),
		eq(anafEntity.environment, config.environment),
		isNull(anafEntity.deletingAt)
	);
	const [entity] = await db
		.update(anafEntity)
		.set({ runId, runUntil: started + budget + leaseMargin, syncError: null })
		.where(
			and(
				scope,
				exists(approvedOwner(db, config.clientId, automatic)),
				availableLease(started),
				automatic ? scanDue(started) : undefined
			)
		)
		.returning();
	if (entity?.connectionUserId) {
		return {
			completion: sync(db, files, entity, runId, config, started, started + budget),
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

function approvedOwner(db: Database, clientId: string, automatic = true) {
	return db
		.select({ id: user.id })
		.from(user)
		.innerJoin(anafConnection, eq(anafConnection.userId, user.id))
		.where(
			and(
				eq(user.id, anafEntity.connectionUserId),
				eq(user.role, 'admin'),
				isNotNull(user.approvedAt),
				or(isNull(user.banned), eq(user.banned, false)),
				automatic
					? and(eq(anafConnection.clientId, clientId), eq(anafConnection.reconnectRequired, false))
					: undefined
			)
		);
}

function availableLease(now: number) {
	return or(isNull(anafEntity.runUntil), lte(anafEntity.runUntil, now));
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
	const from = entity.lastScannedAt === null ? start : Math.max(start, entity.lastScannedAt - day);
	const to = started - clockEndMargin;
	// When an old cursor falls outside ANAF's rolling window, catch up in smaller ranges.
	const recovering =
		entity.scanPage !== null ||
		(entity.lastScannedAt !== null && entity.lastScannedAt < started - maxCatchUpWindow);
	return { from, page: 1, to: recovering ? Math.min(to, from + maxCatchUpWindow) : to };
}

async function processPending(
	db: Database,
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
		db,
		scope.entityId,
		pending.map((entry) => entry.messageId)
	);
	let failure;
	let importedCount = 0;
	for (const entry of pending) {
		if (Date.now() >= until) break;
		const id = entry.messageId;
		const item = and(
			eq(anafEntityPendingInvoice.entityId, scope.entityId),
			eq(anafEntityPendingInvoice.messageId, id)
		);
		try {
			if (!imported.has(id)) {
				const saved = await importVerifiedInvoice(db, files, scope, request, id, entry.direction, {
					notify: entry.notify,
					timeout: remaining(until)
				});
				if (saved) importedCount++;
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
				return { failure: reason, hadWork: true, importedCount };
			}
		}
	}
	return { failure, hadWork: pending.length > 0, importedCount };
}

function remaining(until: number) {
	return Math.max(1, Math.min(15_000, until - Date.now()));
}

function scanDue(now: number) {
	// UUIDv7 sorts by creation time, even when the last scan stopped inside a historical window.
	const cutoff = uuidv7({ msecs: now - recentScanWindow, random: new Uint8Array(16), seq: 0 });
	return or(
		lte(anafEntity.runId, cutoff),
		and(
			isNull(anafEntity.runId),
			or(
				isNull(anafEntity.lastScannedAt),
				lte(anafEntity.lastScannedAt, now - recentScanWindow - clockEndMargin)
			)
		)
	);
}

async function scanPage(
	db: Database,
	scope: InvoiceScope,
	request: AnafRequest,
	{ from, page, to }: Scan,
	runId: string,
	until: number,
	{
		initialScanComplete,
		markInitialComplete
	}: { initialScanComplete: boolean; markInitialComplete: boolean }
) {
	const { hasMore, messages } = await request((token) =>
		listMessagePage(token, scope.environment, scope.cif, from, to, page, remaining(until))
	);
	const eligible = messages.flatMap(({ id, tip }) => {
		const direction = invoiceDirection(tip);
		return direction && anafDownloadId.safeParse(id).success
			? [{ direction, entityId: scope.entityId, messageId: id, notify: initialScanComplete }]
			: [];
	});
	const imported = await importedMessageIds(
		db,
		scope.entityId,
		eligible.map((entry) => entry.messageId)
	);
	const newEntries = eligible.filter((entry) => !imported.has(entry.messageId));
	const inserts = [];
	for (let index = 0; index < newEntries.length; index += 18) {
		inserts.push(
			db
				.insert(anafEntityPendingInvoice)
				.values(newEntries.slice(index, index + 18))
				.onConflictDoNothing()
		);
	}
	const progress = hasMore
		? { scanFrom: from, scanPage: page + 1, scanTo: to }
		: {
				initialScanComplete: initialScanComplete || markInitialComplete,
				lastScannedAt: to,
				scanFrom: null,
				scanPage: null,
				scanTo: null
			};
	const update = db
		.update(anafEntity)
		.set(progress)
		.where(and(eq(anafEntity.id, scope.entityId), eq(anafEntity.runId, runId)));
	await db.batch([update, ...inserts]);
	return hasMore ? { from, page: page + 1, to } : undefined;
}

async function sync(
	db: Database,
	files: R2Bucket,
	entity: Entity,
	runId: string,
	config: AnafSyncConfig,
	started: number,
	until: number
) {
	const active = and(eq(anafEntity.id, entity.id), eq(anafEntity.runId, runId));
	let syncError = null;
	let imported = 0;
	try {
		if (!entity.connectionUserId) throw new AnafApiError('token_rejected');
		const scope = {
			cif: entity.cif,
			entityId: entity.id,
			environment: entity.environment,
			userId: entity.connectionUserId
		};
		const request = createAnafRequest(db, scope.userId, config);
		let cursor: Scan | undefined = beginScan(entity, started);
		while (cursor && Date.now() < until) {
			cursor = await scanPage(db, scope, request, cursor, runId, until, {
				initialScanComplete: entity.initialScanComplete,
				markInitialComplete: cursor.to >= started - recentScanWindow
			});
		}
		while (Date.now() < until) {
			const { failure, hadWork, importedCount } = await processPending(
				db,
				files,
				scope,
				request,
				until
			);
			imported += importedCount;
			if (failure) syncError = failure;
			if (failure || !hadWork) break;
		}
	} catch (error) {
		syncError = batchFailure(error);
	} finally {
		await db.update(anafEntity).set({ runUntil: null, syncError }).where(active);
	}
	return { failure: syncError, imported };
}
