import { and, eq, exists, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';

import { invoiceReadScope } from '#lib/auth/oauth.js';

import type { Database } from '../db/database.js';

import { oauthClient, oauthConsent, user } from '../db/auth.generated.js';
import { anafEntity } from '../db/entity.schema.js';
import { invoiceApiGrant, invoiceMcpGrant } from '../db/integration.schema.js';

export type IntegrationPrincipal =
	| { clientId: string; kind: 'api' }
	| { clientId: string; kind: 'mcp'; resource: string; userId: string };

export function activeClient(clientId: string) {
	return and(
		eq(oauthClient.clientId, clientId),
		or(isNull(oauthClient.disabled), eq(oauthClient.disabled, false))
	);
}

export function approvedUser() {
	return and(isNotNull(user.approvedAt), or(isNull(user.banned), eq(user.banned, false)));
}

export function integrationCanRead(db: Database, principal: IntegrationPrincipal) {
	const client = db.select({ id: oauthClient.clientId }).from(oauthClient);
	if (principal.kind === 'api') {
		return client.where(and(activeClient(principal.clientId), machineClient()));
	}
	return client
		.innerJoin(oauthConsent, eq(oauthConsent.clientId, oauthClient.clientId))
		.innerJoin(user, eq(user.id, oauthConsent.userId))
		.where(
			and(
				activeClient(principal.clientId),
				eq(user.id, principal.userId),
				approvedUser(),
				invoiceConsent(principal.resource)
			)
		);
}

export function integrationEntities(db: Database, principal: IntegrationPrincipal) {
	const grant =
		principal.kind === 'api'
			? db
					.select({ id: invoiceApiGrant.entityId })
					.from(invoiceApiGrant)
					.where(eq(invoiceApiGrant.clientId, principal.clientId))
			: db
					.select({ id: invoiceMcpGrant.entityId })
					.from(invoiceMcpGrant)
					.where(
						and(
							eq(invoiceMcpGrant.clientId, principal.clientId),
							eq(invoiceMcpGrant.userId, principal.userId)
						)
					);
	return and(
		isNull(anafEntity.deletingAt),
		inArray(anafEntity.id, grant),
		exists(integrationCanRead(db, principal))
	);
}

export function invoiceConsent(resource: string) {
	return and(
		jsonContains(oauthConsent.scopes, invoiceReadScope),
		jsonContains(oauthConsent.resources, resource)
	);
}

export function machineClient() {
	return and(
		eq(oauthClient.tokenEndpointAuthMethod, 'client_secret_basic'),
		jsonContains(oauthClient.grantTypes, 'client_credentials'),
		jsonContains(oauthClient.clientCredentialsScopes, invoiceReadScope)
	);
}

function jsonContains(column: Parameters<typeof sql.join>[0][number], value: string) {
	return sql<boolean>`exists (select 1 from json_each(${column}) where value = ${value})`;
}
