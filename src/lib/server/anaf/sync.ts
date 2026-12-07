import { and, count, eq, isNull, lte, or } from 'drizzle-orm';

import type { InvoiceScope } from './invoice-storage.js';
import type { AnafRequest } from './storage.js';

import { anafPendingInvoice, anafWatch } from '../db/anaf-sync.schema.js';
import { createDb } from '../db/index.js';
import { anafDownloadId, anafListDays, invoiceDirection, listMessagePage } from './client.js';
import {
	batchFailure,
	type BatchOutcome,
	importVerifiedInvoice,
	invoiceBatchLimit
} from './invoice-import.js';
import { importedMessageIds } from './invoice-storage.js';

const day = 86_400_000;
const overlap = day;
const clockMargin = 5_000;
const scanAge = 60 * day - 5 * 60_000;
const leaseDuration = 150_000;
const runBudget = 25_000;

type Database = ReturnType<typeof createDb>;
type Watch = typeof anafWatch.$inferSelect;
type WatchOwner = Pick<InvoiceScope, 'environment' | 'userId'>;

export class AnafWatchError extends Error {
	constructor(readonly reason: 'sync_busy' | 'sync_missing') {
		super('Cannot start ANAF synchronization');
	}
}

export async function addWatchedCif(
	binding: D1Database,
	scope: InvoiceScope,
	request: AnafRequest
) {
	const db = createDb(binding, { logQueries: false });
	const [existing] = await db
		.select({ id: anafWatch.id })
		.from(anafWatch)
		.where(and(ownerScope(scope), eq(anafWatch.cif, scope.cif)))
		.limit(1);
	if (existing) return false;
	const end = Date.now() - clockMargin;
	await request((token) =>
		listMessagePage(token, scope.environment, scope.cif, end - anafListDays * day, end, 1)
	);
	const [created] = await db
		.insert(anafWatch)
		.values({ ...scope, id: crypto.randomUUID() })
		.onConflictDoNothing({ target: [anafWatch.userId, anafWatch.environment, anafWatch.cif] })
		.returning({ id: anafWatch.id });
	return Boolean(created);
}

export function listWatchedCifs(binding: D1Database, owner: WatchOwner) {
	return createDb(binding, { logQueries: false })
		.select({
			cif: anafWatch.cif,
			id: anafWatch.id,
			pending: count(anafPendingInvoice.messageId),
			scanPage: anafWatch.scanPage
		})
		.from(anafWatch)
		.leftJoin(anafPendingInvoice, eq(anafWatch.id, anafPendingInvoice.watchId))
		.where(ownerScope(owner))
		.groupBy(anafWatch.id)
		.orderBy(anafWatch.cif);
}

export async function removeWatchedCif(binding: D1Database, owner: WatchOwner, id: string) {
	const db = createDb(binding, { logQueries: false });
	const condition = and(ownerScope(owner), eq(anafWatch.id, id));
	const removed = await db
		.delete(anafWatch)
		.where(and(condition, availableWatch(Date.now())))
		.returning({ id: anafWatch.id });
	if (!removed.length) await throwUnavailableWatch(db, owner, id);
}

export async function syncWatchedCif(
	binding: D1Database,
	files: R2Bucket,
	owner: WatchOwner,
	id: string,
	request: AnafRequest
) {
	const db = createDb(binding, { logQueries: false });
	const started = Date.now();
	const runId = crypto.randomUUID();
	const [watch] = await db
		.update(anafWatch)
		.set({ runId, runUntil: started + leaseDuration })
		.where(and(ownerScope(owner), eq(anafWatch.id, id), availableWatch(started)))
		.returning();
	if (!watch) return throwUnavailableWatch(db, owner, id);
	const active = and(eq(anafWatch.id, id), eq(anafWatch.runId, runId));
	try {
		const scope = { ...owner, cif: watch.cif };
		await scanPage(db, binding, watch, scope, request, started);
		const outcomes = await processPending(
			db,
			binding,
			files,
			id,
			scope,
			request,
			started + runBudget
		);
		const [{ pending }] = await db
			.select({ pending: count() })
			.from(anafPendingInvoice)
			.where(eq(anafPendingInvoice.watchId, id));
		return { cif: watch.cif, outcomes, pending };
	} finally {
		await db.update(anafWatch).set({ runId: null, runUntil: null }).where(active);
	}
}

function availableWatch(now: number) {
	return or(isNull(anafWatch.runUntil), lte(anafWatch.runUntil, now));
}

function ownerScope({ environment, userId }: WatchOwner) {
	return and(eq(anafWatch.environment, environment), eq(anafWatch.userId, userId));
}

async function processPending(
	db: Database,
	binding: D1Database,
	files: R2Bucket,
	watchId: string,
	scope: InvoiceScope,
	request: AnafRequest,
	until: number
) {
	const pending = await db
		.select()
		.from(anafPendingInvoice)
		.where(eq(anafPendingInvoice.watchId, watchId))
		.orderBy(anafPendingInvoice.attempts, anafPendingInvoice.messageId)
		.limit(invoiceBatchLimit);
	const imported = await importedMessageIds(
		binding,
		scope,
		pending.map((entry) => entry.messageId)
	);
	const outcomes: BatchOutcome[] = [];
	for (const entry of pending) {
		if (outcomes.length && Date.now() >= until) break;
		const id = entry.messageId;
		const item = and(eq(anafPendingInvoice.watchId, watchId), eq(anafPendingInvoice.messageId, id));
		try {
			const created =
				!imported.has(id) &&
				(await importVerifiedInvoice(binding, files, scope, request, id, entry.direction));
			await db.delete(anafPendingInvoice).where(item);
			outcomes.push({ id, status: created ? 'imported' : 'existing' });
		} catch (error) {
			const reason = batchFailure(error);
			await db
				.update(anafPendingInvoice)
				.set({ attempts: entry.attempts + 1 })
				.where(item);
			outcomes.push({ id, reason, status: 'failed' });
			if (reason === 'rate_limit' || reason === 'token_rejected' || reason === 'unavailable') break;
		}
	}
	return outcomes;
}

async function scanPage(
	db: Database,
	binding: D1Database,
	watch: Watch,
	scope: InvoiceScope,
	request: AnafRequest,
	started: number
) {
	const end = started - clockMargin;
	const oldest = started - scanAge;
	let from =
		watch.lastScannedAt === null
			? end - anafListDays * day
			: Math.max(oldest, watch.lastScannedAt - overlap);
	let to = end;
	let page = 1;
	if (
		watch.scanFrom !== null &&
		watch.scanFrom >= oldest &&
		watch.scanTo !== null &&
		watch.scanPage !== null
	) {
		from = watch.scanFrom;
		to = watch.scanTo;
		page = watch.scanPage;
	}
	const { hasMore, messages } = await request((token) =>
		listMessagePage(token, scope.environment, scope.cif, from, to, page)
	);
	const eligible = messages.flatMap(({ id, tip }) => {
		const direction = invoiceDirection(tip);
		return direction && anafDownloadId.safeParse(id).success
			? [{ direction, messageId: id, watchId: watch.id }]
			: [];
	});
	const imported = await importedMessageIds(
		binding,
		scope,
		eligible.map((entry) => entry.messageId)
	);
	const newEntries = eligible.filter((entry) => !imported.has(entry.messageId));
	const inserts = [];
	for (let index = 0; index < newEntries.length; index += 24) {
		inserts.push(
			db
				.insert(anafPendingInvoice)
				.values(newEntries.slice(index, index + 24))
				.onConflictDoNothing()
		);
	}
	const progress = hasMore
		? { scanFrom: from, scanPage: page + 1, scanTo: to }
		: { lastScannedAt: to, scanFrom: null, scanPage: null, scanTo: null };
	const update = db
		.update(anafWatch)
		.set(progress)
		.where(and(eq(anafWatch.id, watch.id), eq(anafWatch.runId, watch.runId ?? '')));
	await db.batch([update, ...inserts]);
}

async function throwUnavailableWatch(db: Database, owner: WatchOwner, id: string): Promise<never> {
	const [watch] = await db
		.select({ id: anafWatch.id })
		.from(anafWatch)
		.where(and(ownerScope(owner), eq(anafWatch.id, id)))
		.limit(1);
	throw new AnafWatchError(watch ? 'sync_busy' : 'sync_missing');
}
