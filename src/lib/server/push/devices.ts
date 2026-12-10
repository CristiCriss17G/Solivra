import { and, eq, sql } from 'drizzle-orm';

import type { Database } from '../db/database.js';
import type { BrowserSubscription } from './subscription.js';

import { isApproved } from '../auth/approval.js';
import { pushInvoiceEvent, pushSubscription } from '../db/push.schema.js';

type Viewer = App.Locals['user'];

export async function ownsPushDevice(db: Database, viewer: Viewer, endpoint: string) {
	if (!viewer || !isApproved(viewer)) return false;
	const [record] = await db
		.select({ found: sql<number>`1` })
		.from(pushSubscription)
		.where(and(eq(pushSubscription.endpoint, endpoint), eq(pushSubscription.userId, viewer.id)))
		.limit(1);
	return Boolean(record);
}

export async function registerPushDevice(
	db: Database,
	viewer: Viewer,
	{ endpoint, keys }: BrowserSubscription,
	locale: 'en' | 'ro'
) {
	if (!viewer || !isApproved(viewer)) return false;
	const latest = db
		.select({ sequence: sql<number>`coalesce(max(${pushInvoiceEvent.sequence}), 0)` })
		.from(pushInvoiceEvent);
	const start = sql<number>`(${latest})`;
	const values = { ...keys, endpoint, lastEvent: start, locale, userId: viewer.id };
	await db
		.insert(pushSubscription)
		.values(values)
		.onConflictDoUpdate({
			set: {
				...keys,
				lastEvent: sql<number>`case when ${pushSubscription.userId} = ${viewer.id}
				then ${pushSubscription.lastEvent} else ${start} end`,
				leaseId: null,
				leaseUntil: null,
				locale,
				userId: viewer.id
			},
			target: pushSubscription.endpoint
		});
	return true;
}

export async function removePushDevice(db: Database, viewer: Viewer, endpoint: string) {
	if (!viewer || !isApproved(viewer)) return false;
	await db
		.delete(pushSubscription)
		.where(and(eq(pushSubscription.endpoint, endpoint), eq(pushSubscription.userId, viewer.id)));
	return true;
}
