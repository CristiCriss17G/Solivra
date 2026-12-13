import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';

import { invoiceReadScope } from '#lib/auth/oauth.js';

import type { Database } from '../db/database.js';

import { isAdmin } from '../auth/approval.js';
import { invoiceApiResource, mcpResource } from '../auth/oauth.js';
import { oauthClient, oauthConsent, user } from '../db/auth.generated.js';
import { anafEntity } from '../db/entity.schema.js';
import { invoiceApiGrant, invoiceMcpGrant } from '../db/integration.schema.js';
import {
	activeClient,
	approvedUser,
	integrationCanRead,
	invoiceConsent,
	machineClient
} from './access.js';

type Authorization = { actor: App.Locals['user']; db: Database };

export async function createInvoiceClient(
	{ actor, db }: Authorization,
	auth: App.Locals['auth'],
	headers: Headers,
	name: string,
	ids: string[]
) {
	if (!(await currentAdmin(db, actor))) return { status: 'forbidden' } as const;
	if (!ids.length || !(await validEntities(db, ids))) return { status: 'entities' } as const;
	const client = await auth.api.adminCreateOAuthClient({
		body: {
			client_credentials_scopes: [invoiceReadScope],
			client_name: name,
			grant_types: ['client_credentials'],
			resources: [invoiceApiResource(auth.options.baseURL)],
			token_endpoint_auth_method: 'client_secret_basic'
		},
		headers
	});
	let ready = false;
	try {
		if (!client.client_secret) throw new Error('API client was not issued a secret');
		const saved = await saveApiGrants({ actor, db }, client.client_id, ids);
		if (saved !== 'saved') return { status: saved } as const;
		ready = true;
		return {
			credentials: { clientId: client.client_id, clientSecret: client.client_secret },
			status: 'created'
		} as const;
	} finally {
		if (!ready) {
			try {
				await db.delete(oauthClient).where(eq(oauthClient.clientId, client.client_id));
			} catch {
				console.warn('Incomplete invoice API client creation could not be cleaned up');
			}
		}
	}
}

export async function disableInvoiceClient({ actor, db }: Authorization, clientId: string) {
	if (!(await currentAdmin(db, actor))) return 'forbidden';
	const [disabled] = await db
		.update(oauthClient)
		.set({ disabled: true, updatedAt: new Date() })
		.where(and(activeClient(clientId), machineClient()))
		.returning({ id: oauthClient.clientId });
	return disabled ? 'disabled' : 'missing';
}

export async function listManagedIntegrations({ actor, db }: Authorization, origin: string) {
	if (!(await currentAdmin(db, actor))) return;
	const [entities, api, apiGrants, mcp, mcpGrants] = await db.batch([
		db
			.select({
				cif: anafEntity.cif,
				environment: anafEntity.environment,
				id: anafEntity.id,
				name: anafEntity.name
			})
			.from(anafEntity)
			.where(isNull(anafEntity.deletingAt))
			.orderBy(anafEntity.name, anafEntity.id),
		db
			.select({ clientId: oauthClient.clientId, name: oauthClient.name })
			.from(oauthClient)
			.where(
				and(machineClient(), or(isNull(oauthClient.disabled), eq(oauthClient.disabled, false)))
			)
			.orderBy(oauthClient.name, oauthClient.clientId),
		db.select().from(invoiceApiGrant),
		db
			.selectDistinct({
				clientId: oauthClient.clientId,
				email: user.email,
				name: oauthClient.name,
				userId: user.id
			})
			.from(oauthConsent)
			.innerJoin(oauthClient, eq(oauthConsent.clientId, oauthClient.clientId))
			.innerJoin(user, eq(oauthConsent.userId, user.id))
			.where(
				and(
					approvedUser(),
					invoiceConsent(mcpResource(origin)),
					or(isNull(oauthClient.disabled), eq(oauthClient.disabled, false))
				)
			)
			.orderBy(oauthClient.name, user.email, oauthClient.clientId),
		db.select().from(invoiceMcpGrant)
	]);
	return {
		api: api.map((client) => ({
			...client,
			entityIds: apiGrants
				.filter(({ clientId }) => client.clientId === clientId)
				.map(({ entityId }) => entityId)
		})),
		entities,
		mcp: mcp.map((connection) => ({
			...connection,
			entityIds: mcpGrants
				.filter(
					({ clientId, userId }) => connection.clientId === clientId && connection.userId === userId
				)
				.map(({ entityId }) => entityId)
		}))
	};
}

export async function saveApiGrants({ actor, db }: Authorization, clientId: string, ids: string[]) {
	if (!(await currentAdmin(db, actor))) return 'forbidden';
	if (!(await integrationCanRead(db, { clientId, kind: 'api' }).limit(1)).length) return 'missing';
	if (!(await validEntities(db, ids))) return 'entities';
	const remove = db.delete(invoiceApiGrant).where(eq(invoiceApiGrant.clientId, clientId));
	const selected = selectedEntities(ids);
	const insert = db.insert(invoiceApiGrant).select(
		db
			.select({ clientId: sql<string>`${clientId}`.as('client_id'), entityId: anafEntity.id })
			.from(anafEntity)
			.where(selected)
	);
	await db.batch([remove, insert]);
	return 'saved';
}

export async function saveMcpGrants(
	{ actor, db }: Authorization,
	{ clientId, resource, userId }: { clientId: string; resource: string; userId: string },
	ids: string[]
) {
	if (!(await currentAdmin(db, actor))) return 'forbidden';
	if (!(await integrationCanRead(db, { clientId, kind: 'mcp', resource, userId }).limit(1)).length)
		return 'missing';
	if (!(await validEntities(db, ids))) return 'entities';
	const remove = db
		.delete(invoiceMcpGrant)
		.where(and(eq(invoiceMcpGrant.clientId, clientId), eq(invoiceMcpGrant.userId, userId)));
	const insert = db.insert(invoiceMcpGrant).select(
		db
			.select({
				clientId: sql<string>`${clientId}`.as('client_id'),
				entityId: anafEntity.id,
				userId: sql<string>`${userId}`.as('user_id')
			})
			.from(anafEntity)
			.where(selectedEntities(ids))
	);
	await db.batch([remove, insert]);
	return 'saved';
}

async function currentAdmin(db: Database, actor: App.Locals['user']) {
	if (!actor || !isAdmin(actor)) return false;
	const [authorized] = await db
		.select({ id: user.id })
		.from(user)
		.where(and(eq(user.id, actor.id), eq(user.role, 'admin'), approvedUser()))
		.limit(1);
	return Boolean(authorized);
}

function selectedEntities(ids: string[]) {
	return and(
		isNull(anafEntity.deletingAt),
		inArray(anafEntity.id, sql`(select value from json_each(${JSON.stringify(ids)}))`)
	);
}

async function validEntities(db: Database, ids: string[]) {
	if (!ids.length) return true;
	const selected = await db
		.select({ id: anafEntity.id })
		.from(anafEntity)
		.where(selectedEntities(ids));
	return selected.length === ids.length;
}
