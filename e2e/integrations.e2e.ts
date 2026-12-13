import type { APIRequestContext } from '@playwright/test';

import { expect, test } from '@playwright/test';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { v7 as uuidv7 } from 'uuid';

import { runSql, signIn } from './fixtures.ts';

test.use({ locale: 'ro-RO' });

test('authorizes invoice API clients and MCP connections per entity', async ({
	baseURL,
	page,
	request
}) => {
	test.setTimeout(60_000);
	const origin = baseURL ?? 'http://localhost:4173';
	const api = new URL('/api/v1', origin).href;
	const mcp = new URL('/mcp', origin).href;
	const first = { cif: randomInt(10_000_000, 50_000_000), id: uuidv7(), name: 'Firma Permisă' };
	const second = { cif: randomInt(50_000_000, 99_999_999), id: uuidv7(), name: 'Firma Separată' };
	const a = uuidv7();
	const b = uuidv7();
	const c = uuidv7();
	const pending = uuidv7();
	const clientIds: string[] = [];
	await signIn(page, 'admin@example.com');
	try {
		runSql(
			[
				...[first, second].map(
					({ cif, id, name }) =>
						`insert into anaf_entity (id,cif,environment,name) values ('${id}','${cif}','test','${name}')`
				),
				testInvoice(a, first, 'A1', '2026-11-21'),
				testInvoice(b, first, 'A2', '2026-12-01'),
				testInvoice(c, second, 'B1', '2026-12-11'),
				testInvoice(pending, first, 'P1', '2026-12-12', false),
				`insert into invoice_item(invoice_id,position,name) values('${a}',1,'Servicii')`
			].join('; ')
		);

		const absent = await page.request.get('/api/v1/invoices');
		expect(absent.status()).toBe(401);
		expect(absent.headers()['www-authenticate']).toContain('oauth-protected-resource/api/v1');
		const metadata = await request.get('/.well-known/oauth-protected-resource/api/v1');
		expect((await metadata.json()).resource).toBe(api);

		await page.setViewportSize({ height: 844, width: 390 });
		await page.goto('/integrations');
		await expect(page.getByRole('heading', { name: 'Cum folosești API-ul' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Conectează un client MCP' })).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
		await page.getByLabel('Numele aplicației').fill('Client de test');
		await page.getByRole('checkbox', { name: /Firma Permisă/ }).check();
		await page.getByRole('button', { name: 'Creează un client API' }).click();
		const credentials = page.getByRole('heading', { name: 'Datele clientului OAuth' });
		await expect(credentials).toBeVisible();
		const clientId = await page
			.getByText('Client ID', { exact: true })
			.locator('..')
			.locator('dd')
			.innerText();
		const clientSecret = await page
			.getByText('Client secret', { exact: true })
			.locator('..')
			.locator('dd')
			.innerText();
		clientIds.push(clientId);
		await page.reload();
		await expect(credentials).toHaveCount(0);

		const machineAuth = {
			authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`
		};
		const exchange = await request.post('/api/auth/oauth2/token', {
			form: { grant_type: 'client_credentials', resource: api, scope: 'invoices:read' },
			headers: machineAuth
		});
		expect(exchange.status()).toBe(200);
		const apiToken: string = (await exchange.json()).access_token;
		const apiHeaders = { authorization: `Bearer ${apiToken}` };

		const visible = await apiRead('/api/v1/entities');
		expect(visible.entities.map((entity: { id: string }) => entity.id)).toEqual([first.id]);
		const firstPage = await apiRead('/api/v1/invoices?limit=1');
		expect(firstPage.invoices.map((item: { id: string }) => item.id)).toEqual([b]);
		expect(firstPage.nextCursor).toBeTruthy();
		const nextPage = await apiRead(
			`/api/v1/invoices?limit=1&cursor=${encodeURIComponent(firstPage.nextCursor)}`
		);
		expect(nextPage.invoices.map((item: { id: string }) => item.id)).toEqual([a]);
		expect(nextPage.nextCursor).toBeNull();
		const detail = await apiRead(`/api/v1/invoices/${a}`);
		expect(detail.invoice).toMatchObject({ entityId: first.id, id: a, total: '123.45' });
		expect(detail.items).toMatchObject([{ name: 'Servicii' }]);
		expect(detail.invoice).not.toHaveProperty('archiveKey');
		expect(
			(await request.get(`/api/v1/invoices/${pending}`, { headers: apiHeaders })).status()
		).toBe(404);
		expect((await request.get(`/api/v1/invoices/${c}`, { headers: apiHeaders })).status()).toBe(
			404
		);
		expect(
			(
				await request.get('/api/v1/invoices?dateFrom=2026-12-31&dateTo=2026-12-01', {
					headers: apiHeaders
				})
			).status()
		).toBe(400);
		expect((await request.get('/mcp', { headers: apiHeaders })).status()).toBe(401);

		const registration = await request.post('/api/auth/oauth2/register', {
			data: {
				client_name: 'Agent de test',
				grant_types: ['authorization_code'],
				redirect_uris: ['http://127.0.0.1:49152/callback'],
				response_types: ['code'],
				scope: 'invoices:read',
				token_endpoint_auth_method: 'none'
			}
		});
		expect(registration.status(), registration.ok() ? undefined : await registration.text()).toBe(
			201
		);
		const mcpClient: string = (await registration.json()).client_id;
		clientIds.push(mcpClient);
		const verifier = randomBytes(32).toString('base64url');
		const query = new URLSearchParams({
			client_id: mcpClient,
			code_challenge: createHash('sha256').update(verifier).digest('base64url'),
			code_challenge_method: 'S256',
			redirect_uri: 'http://127.0.0.1:49152/callback',
			resource: mcp,
			response_type: 'code',
			scope: 'invoices:read',
			state: randomBytes(24).toString('base64url')
		});
		await page.goto(`/api/auth/oauth2/authorize?${query}`);
		await expect(page).toHaveURL((url) => url.pathname === '/oauth/consent');
		const signed = await page.locator('input[name=oauthQuery]').inputValue();
		const consent = await page.request.post('/oauth/consent', {
			form: { decision: 'allow', oauthQuery: signed },
			headers: { accept: 'text/html', origin },
			maxRedirects: 0
		});
		expect(consent.status()).toBe(303);
		const callback = new URL(consent.headers().location);
		expect(callback.origin).toBe('http://127.0.0.1:49152');
		expect(callback.searchParams.get('state')).toBe(query.get('state'));
		const code = callback.searchParams.get('code');
		expect(code).toBeTruthy();
		const personalToken = await request.post('/api/auth/oauth2/token', {
			form: {
				client_id: mcpClient,
				code: code ?? '',
				code_verifier: verifier,
				grant_type: 'authorization_code',
				redirect_uri: 'http://127.0.0.1:49152/callback',
				resource: mcp
			}
		});
		expect(personalToken.status()).toBe(200);
		const mcpToken: string = (await personalToken.json()).access_token;
		expect(
			(
				await request.get('/api/v1/entities', { headers: { authorization: `Bearer ${mcpToken}` } })
			).status()
		).toBe(401);
		expect((await callTool(request, mcpToken, 'list_entities')).structuredContent.entities).toEqual(
			[]
		);

		await page.goto('/integrations');
		const mcpForm = page.locator('form[action="?/saveMcp"]');
		await mcpForm.getByRole('checkbox', { name: /Firma Separată/ }).check();
		await mcpForm.getByRole('button', { name: 'Salvează permisiunile' }).click();
		await expect(page.getByText('Permisiunile au fost actualizate.')).toBeVisible();
		const mcpList = await callTool(request, mcpToken, 'list_invoices', {}, '2026-07-28');
		expect(mcpList.structuredContent.invoices.map((item: { id: string }) => item.id)).toEqual([c]);
		expect((await callTool(request, mcpToken, 'get_invoice', { id: a })).isError).toBe(true);
		expect(
			(await callTool(request, mcpToken, 'get_invoice', { id: c })).structuredContent.invoice.id
		).toBe(c);

		await mcpForm.getByRole('checkbox', { name: /Firma Separată/ }).uncheck();
		await mcpForm.getByRole('button', { name: 'Salvează permisiunile' }).click();
		await expect
			.poll(async () => (await callTool(request, mcpToken, 'get_invoice', { id: c })).isError)
			.toBe(true);
		const apiForm = page.locator('form[action="?/saveApi"]');
		await apiForm.getByRole('checkbox', { name: /Firma Permisă/ }).uncheck();
		await apiForm.getByRole('button', { name: 'Salvează permisiunile' }).click();
		await expect
			.poll(async () =>
				(await request.get(`/api/v1/invoices/${a}`, { headers: apiHeaders })).status()
			)
			.toBe(404);
		await page.getByText('Revocă accesul clientului', { exact: true }).click();
		await page.getByRole('button', { name: 'Revocă definitiv' }).click();
		await expect
			.poll(async () => (await request.get('/api/v1/entities', { headers: apiHeaders })).status())
			.toBe(403);

		async function apiRead(path: string) {
			const result = await request.get(path, { headers: apiHeaders });
			expect(result.status()).toBe(200);
			expect(result.headers()['cache-control']).toBe('private, no-store');
			return result.json();
		}
	} finally {
		runSql(
			[
				...clientIds.map((id) => `delete from oauth_client where client_id = '${id}'`),
				`delete from invoice where id in ('${[a, b, c, pending].join("','")}')`,
				`delete from anaf_entity where id in ('${first.id}','${second.id}')`
			].join('; ')
		);
	}
});

async function callTool(
	request: APIRequestContext,
	token: string,
	name: string,
	args = {},
	protocolVersion = '2025-11-25'
) {
	const modern = protocolVersion === '2026-07-28';
	const params = {
		...(modern && {
			_meta: {
				'io.modelcontextprotocol/clientCapabilities': {},
				'io.modelcontextprotocol/protocolVersion': protocolVersion
			}
		}),
		arguments: args,
		name
	};
	const response = await request.post('/mcp', {
		data: { id: 1, jsonrpc: '2.0', method: 'tools/call', params },
		headers: {
			...(modern && { 'mcp-method': 'tools/call', 'mcp-name': name }),
			accept: 'application/json, text/event-stream',
			authorization: `Bearer ${token}`,
			'mcp-protocol-version': protocolVersion
		}
	});
	expect(response.status()).toBe(200);
	const body = await response.text();
	const payload = body.startsWith('{')
		? body
		: body
				.split('\n')
				.find((line) => line.startsWith('data: '))
				?.slice(6);
	expect(payload).toBeTruthy();
	const parsed = JSON.parse(payload ?? '{}');
	expect(parsed.error).toBeUndefined();
	return parsed.result;
}

function testInvoice(
	id: string,
	entity: { cif: number; id: string },
	number: string,
	issueDate: string,
	accepted = true
) {
	return `insert into invoice (archive_key,accepted_at,cif,currency,direction,entity_id,environment,expires_at,id,issue_date,item_count,message_id,number,total,user_id)
		select '${id}.zip',${accepted ? Date.now() : 'null'},'${entity.cif}','RON','received','${entity.id}','test',${Date.now() + 3_600_000},'${id}','${issueDate}',1,'${id}','${number}','123.45',user.id from user where user.email='admin@example.com'`;
}
