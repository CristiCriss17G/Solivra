import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	downloadMessage,
	listMessagePage,
	listMessages,
	lookupTaxpayer,
	normalizeEntityCif,
	refreshAccessToken
} from './client.js';

afterEach(() => vi.unstubAllGlobals());

describe('ANAF taxpayer registry', () => {
	it('looks up the CUI using the date in Romania and reads only the matching record', async () => {
		const fetch = vi.fn().mockResolvedValue(
			Response.json({
				found: [
					{
						date_generale: {
							adresa: ' Galați ',
							cui: '12345678',
							denumire: ' Atelier Test ',
							nrRegCom: ''
						}
					}
				],
				notFound: []
			})
		);
		vi.stubGlobal('fetch', fetch);
		const cif = normalizeEntityCif('RO 0012345678');
		expect(cif).toBe('12345678');
		await expect(lookupTaxpayer('12345678', new Date('2026-12-01T22:30:00Z'))).resolves.toEqual({
			address: 'Galați',
			name: 'Atelier Test',
			registrationNumber: null
		});
		expect(fetch).toHaveBeenCalledWith(
			'https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva',
			expect.objectContaining({
				body: '[{"cui":12345678,"data":"2026-12-02"}]',
				method: 'POST',
				redirect: 'manual'
			})
		);
	});

	it('distinguishes an unknown CUI from a malformed registry response', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValueOnce(Response.json({ found: [], notFound: [12345678] }))
				.mockResolvedValueOnce(Response.json({ found: [], notFound: [] }))
		);
		await expect(lookupTaxpayer('12345678')).resolves.toBeUndefined();
		await expect(lookupTaxpayer('12345678')).rejects.toMatchObject({ reason: 'response' });
	});
});

describe('RO e-Factura', () => {
	it('reads the pagination metadata and keeps the selected time window', async () => {
		const fetch = vi
			.fn()
			.mockResolvedValue(Response.json({ mesaje: [{ id: '44' }], numar_total_pagini: '2' }));
		vi.stubGlobal('fetch', fetch);
		await expect(
			listMessagePage('fake-token', 'test', '12345678', 1000, 2000, 1)
		).resolves.toMatchObject({ hasMore: true, messages: [{ id: '44' }] });
		expect(fetch).toHaveBeenCalledWith(
			new URL(
				'https://api.anaf.ro/test/FCTEL/rest/listaMesajePaginatieFactura?cif=12345678&endTime=2000&pagina=1&startTime=1000'
			),
			expect.objectContaining({ redirect: 'manual' })
		);
	});

	it('keeps an empty paginated window separate from ANAF errors', async () => {
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(Response.json({ eroare: 'Nu există mesaje în intervalul selectat' }))
			.mockResolvedValueOnce(Response.json({ eroare: 'Nu aveti drept in SPV' }));
		vi.stubGlobal('fetch', fetch);
		await expect(listMessagePage('fake-token', 'prod', '12345678', 1000, 2000, 1)).resolves.toEqual(
			{ hasMore: false, messages: [] }
		);
		await expect(
			listMessagePage('fake-token', 'prod', '12345678', 1000, 2000, 1)
		).rejects.toMatchObject({ reason: 'forbidden' });
	});

	it.each(['prod', 'test'] as const)(
		'lists messages in the configured %s environment',
		async (environment) => {
			const fetch = vi.fn().mockResolvedValue(Response.json({ mesaje: [{ id: '42' }] }));
			vi.stubGlobal('fetch', fetch);

			await expect(listMessages('fake-token', environment, '12345678')).resolves.toMatchObject([
				{ id: '42' }
			]);
			expect(fetch).toHaveBeenCalledWith(
				new URL(
					`https://api.anaf.ro/${environment}/FCTEL/rest/listaMesajeFactura?cif=12345678&zile=60`
				),
				expect.objectContaining({ redirect: 'manual' })
			);
		}
	);

	it('streams an unmodified ZIP even when the signature spans chunks', async () => {
		const original = new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3, 4, 255]);
		const source = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(original.slice(0, 1));
				controller.enqueue(original.slice(1, 6));
				controller.enqueue(original.slice(6));
				controller.close();
			}
		});
		const fetch = vi.fn().mockResolvedValue(
			new Response(source, {
				headers: { 'content-type': 'application/octet-stream' }
			})
		);
		vi.stubGlobal('fetch', fetch);

		const body = await downloadMessage('fake-token', 'prod', '42');
		expect(new Uint8Array(await new Response(body).arrayBuffer())).toEqual(original);
		expect(fetch).toHaveBeenCalledWith(
			new URL('https://api.anaf.ro/prod/FCTEL/rest/descarcare?id=42'),
			expect.objectContaining({
				headers: expect.objectContaining({ authorization: 'Bearer fake-token' }),
				redirect: 'manual'
			})
		);
	});

	it.each([
		[
			'Fișierul nu mai poate fi descărcat pentru că a trecut perioada de 60 de zile',
			'document_expired'
		],
		['Nu aveți dreptul să descărcați acest mesaj', 'forbidden'],
		['Fișier indisponibil', 'response']
	])('rejects a 200 response carrying the error %s', async (eroare, reason) => {
		const response = new Response(JSON.stringify({ eroare }), {
			headers: { 'content-type': 'application/zip' }
		});
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

		await expect(downloadMessage('fake-token', 'test', '42')).rejects.toMatchObject({ reason });
	});
});

describe('ANAF OAuth refresh', () => {
	const client = { clientId: 'public-client', clientSecret: 'fake-secret' };

	it('uses ANAF form encoding and retains the old refresh token when omitted', async () => {
		const fetch = vi
			.fn()
			.mockResolvedValue(Response.json({ access_token: 'fresh-access', expires_in: 3600 }));
		vi.stubGlobal('fetch', fetch);
		await expect(refreshAccessToken(client, 'old-refresh')).resolves.toMatchObject({
			expiresAt: expect.any(Date),
			tokens: { accessToken: 'fresh-access', refreshToken: 'old-refresh' }
		});
		expect(fetch).toHaveBeenCalledWith(
			'https://logincert.anaf.ro/anaf-oauth2/v1/token',
			expect.objectContaining({
				body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: 'old-refresh' }),
				method: 'POST',
				redirect: 'manual'
			})
		);
	});

	it('distinguishes an invalid refresh grant from ANAF downtime', async () => {
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }))
			.mockResolvedValueOnce(new Response(null, { status: 503 }));
		vi.stubGlobal('fetch', fetch);
		await expect(refreshAccessToken(client, 'old-refresh')).rejects.toMatchObject({
			reason: 'token_rejected'
		});
		await expect(refreshAccessToken(client, 'old-refresh')).rejects.toMatchObject({
			reason: 'unavailable'
		});
	});
});
