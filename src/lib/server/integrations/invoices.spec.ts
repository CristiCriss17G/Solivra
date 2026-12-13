import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { v7 as uuidv7 } from 'uuid';
import { expect, test, vi } from 'vitest';

import { createDatabaseAccessor } from '../db/database.js';
import { getIntegrationInvoice, listIntegrationInvoices } from './invoices.js';

const resource = 'https://solivra.example/mcp';
const files = { get: vi.fn().mockResolvedValue(null) };

test('scopes archived invoice reads to the client and to the MCP account', async () => {
	const fixture = sqliteFixture();
	try {
		const db = createDatabaseAccessor({ logger: false })(d1Fixture(fixture));
		const north = uuidv7();
		const south = uuidv7();
		const archived = uuidv7();
		const privateInvoice = uuidv7();
		const inReview = uuidv7();
		const now = Date.now();
		fixture.exec(`
			insert into user (id,email,name,approved_at) values
				('one','one@example.com','One',${now}),
				('two','two@example.com','Two',${now});
			insert into oauth_client (id,client_id,redirect_uris,token_endpoint_auth_method,grant_types,client_credentials_scopes)
				values ('api','api','[]','client_secret_basic','["client_credentials"]','["invoices:read"]'),
				('agent','agent','[]','none','["authorization_code"]','[]');
			insert into oauth_consent (id,client_id,user_id,scopes,resources,created_at,updated_at) values
				('consent1','agent','one','["invoices:read"]','["${resource}"]',${now},${now}),
				('consent2','agent','two','["invoices:read"]','["${resource}"]',${now},${now});
			insert into anaf_entity (id,cif,environment,name)
				values ('${north}','1234567','test','North'), ('${south}','2345678','test','South');
			insert into invoice_api_grant (client_id,entity_id) values ('api','${north}');
			insert into invoice_mcp_grant (client_id,user_id,entity_id)
				values ('agent','one','${north}'), ('agent','two','${south}');
			insert into invoice (id,entity_id,cif,environment,message_id,accepted_at,expires_at,archive_key,issue_date,number,direction,currency,total,item_count,user_id) values
				('${archived}','${north}','1234567','test','1',${now},null,'archived.zip','2026-12-01','North 1','received','RON','10.00',1,'one'),
				('${privateInvoice}','${south}','2345678','test','2',${now},null,'private.zip','2026-12-02','South 1','received','RON','20.00',1,'one'),
				('${inReview}','${north}','1234567','test','3',null,${now + 86_400_000},'review.zip','2026-12-03','Review 1','received','RON','30.00',1,'one');
			insert into invoice_item(invoice_id,position,name) values ('${archived}',1,'Servicii');
		`);
		const api = { clientId: 'api', kind: 'api' } as const;
		const memberOne = { clientId: 'agent', kind: 'mcp', resource, userId: 'one' } as const;
		const memberTwo = { ...memberOne, userId: 'two' };
		expect((await listIntegrationInvoices(db, api, {})).invoices.map(({ id }) => id)).toEqual([
			archived
		]);
		expect((await listIntegrationInvoices(db, memberOne, {})).invoices.map(({ id }) => id)).toEqual(
			[archived]
		);
		expect((await listIntegrationInvoices(db, memberTwo, {})).invoices.map(({ id }) => id)).toEqual(
			[privateInvoice]
		);
		expect(await getIntegrationInvoice(db, files, api, archived)).toMatchObject({
			invoice: { entityId: north, id: archived, total: '10.00' },
			items: [{ name: 'Servicii' }]
		});
		expect(await getIntegrationInvoice(db, files, memberTwo, archived)).toBeUndefined();
		expect(await getIntegrationInvoice(db, files, memberOne, inReview)).toBeUndefined();
		fixture.exec(
			"delete from oauth_consent where id='consent1'; update oauth_client set disabled=1 where client_id='api'"
		);
		expect((await listIntegrationInvoices(db, memberOne, {})).invoices).toEqual([]);
		expect((await listIntegrationInvoices(db, api, {})).invoices).toEqual([]);
	} finally {
		fixture.close();
	}
});

function d1Fixture(fixture: DatabaseSync) {
	const binding = {
		batch: async (statements: { all(): Promise<unknown> }[]) =>
			Promise.all(statements.map((statement) => statement.all())),
		prepare(query: string) {
			return {
				bind(...params: SQLInputValue[]) {
					const statement = fixture.prepare(query);
					return {
						all: async () => ({ results: statement.all(...params) }),
						raw: async () => {
							statement.setReturnArrays(true);
							return statement.all(...params);
						}
					};
				}
			};
		}
	};
	return binding as unknown as D1Database;
}

function sqliteFixture() {
	const fixture = new DatabaseSync(':memory:');
	const migrations = new URL('../../../../drizzle/', import.meta.url);
	for (const migration of readdirSync(migrations).sort()) {
		fixture.exec(readFileSync(new URL(`${migration}/migration.sql`, migrations), 'utf8'));
	}
	return fixture;
}
