import { and, count, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';

import type { AnafEntityRegistration } from '../db/anaf.schema.js';
import type { getAnafConfig } from './config.js';

import { isAdmin, isApproved } from '../auth/access.js';
import { anafEntity, anafEntityPendingInvoice } from '../db/entity.schema.js';
import { getDb } from '../db/index.js';
import { listMessagePage } from './client.js';
import { createAnafRequest } from './storage.js';

type Config = NonNullable<ReturnType<typeof getAnafConfig>>;
type EntityKey = Pick<AnafEntityRegistration, 'cif' | 'environment'>;

export async function findEntityId(binding: D1Database, { cif, environment }: EntityKey) {
	const [row] = await getDb(binding)
		.select({ id: anafEntity.id })
		.from(anafEntity)
		.where(
			and(
				eq(anafEntity.cif, cif),
				eq(anafEntity.environment, environment),
				isNull(anafEntity.deletingAt)
			)
		)
		.limit(1);
	return row?.id;
}

export async function listEntities(binding: D1Database, viewer: App.Locals['user']) {
	if (!isApproved(viewer)) return [];
	const rows = await getDb(binding)
		.select({
			address: anafEntity.address,
			cif: anafEntity.cif,
			connectionUserId: anafEntity.connectionUserId,
			deletingAt: anafEntity.deletingAt,
			environment: anafEntity.environment,
			id: anafEntity.id,
			lastScannedAt: anafEntity.lastScannedAt,
			name: anafEntity.name,
			pending: count(anafEntityPendingInvoice.messageId),
			registrationNumber: anafEntity.registrationNumber,
			runUntil: anafEntity.runUntil,
			scanPage: anafEntity.scanPage,
			syncError: anafEntity.syncError
		})
		.from(anafEntity)
		.leftJoin(anafEntityPendingInvoice, eq(anafEntity.id, anafEntityPendingInvoice.entityId))
		.where(isAdmin(viewer) ? undefined : isNull(anafEntity.deletingAt))
		.groupBy(anafEntity.id)
		.orderBy(anafEntity.name, anafEntity.environment);
	const now = Date.now();
	return rows.map(({ connectionUserId, runUntil, scanPage, ...row }) => ({
		...row,
		inProgress: scanPage !== null || row.pending > 0,
		ownsConnection: connectionUserId === viewer?.id,
		running: runUntil !== null && runUntil > now
	}));
}

export function listEntityOptions(binding: D1Database, viewer: App.Locals['user']) {
	if (!isApproved(viewer)) return [];
	return getDb(binding)
		.select({
			cif: anafEntity.cif,
			environment: anafEntity.environment,
			id: anafEntity.id,
			name: anafEntity.name
		})
		.from(anafEntity)
		.where(isNull(anafEntity.deletingAt))
		.orderBy(anafEntity.name, anafEntity.environment, anafEntity.id);
}

export async function registerEntity(
	binding: D1Database,
	actor: App.Locals['user'],
	entity: AnafEntityRegistration,
	config: Config
) {
	if (!actor || !isAdmin(actor) || entity.environment !== config.environment) return;
	if (await findEntityId(binding, entity)) return;

	const request = createAnafRequest(getDb(binding), actor.id, config);
	const end = Date.now() - 5_000;
	await request((token) =>
		listMessagePage(token, entity.environment, entity.cif, end - 86_400_000, end, 1)
	);
	const [created] = await getDb(binding)
		.insert(anafEntity)
		.values({ ...entity, connectionUserId: actor.id, id: uuidv7() })
		.onConflictDoNothing({ target: [anafEntity.environment, anafEntity.cif] })
		.returning({ id: anafEntity.id });
	return created?.id;
}
