import { Buffer } from 'node:buffer';
import { z } from 'zod';

const authorizeEndpoint = 'https://logincert.anaf.ro/anaf-oauth2/v1/authorize';
const tokenEndpoint = 'https://logincert.anaf.ro/anaf-oauth2/v1/token';
const helloEndpoint = 'https://api.anaf.ro/TestOauth/jaxrs/hello?name=Solivra';
const registryEndpoint = 'https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva';
export const anafListDays = 60;

export const anafDownloadFailure = z.enum([
	'document_expired',
	'forbidden',
	'rate_limit',
	'relist',
	'response',
	'token_rejected',
	'unavailable'
]);

export type AnafConfig = { clientId: string; clientSecret: string; redirectUri: string };
type AnafApiFailure = Exclude<z.infer<typeof anafDownloadFailure>, 'relist'>;

type AnafEnvironment = 'prod' | 'test';

export class AnafApiError extends Error {
	get status() {
		return {
			document_expired: 410,
			forbidden: 403,
			rate_limit: 429,
			response: 502,
			token_rejected: 409,
			unavailable: 503
		}[this.reason];
	}

	constructor(readonly reason: AnafApiFailure) {
		super('ANAF request failed');
	}
}

const tokenSchema = z.object({
	access_token: z.string().regex(/^[A-Za-z0-9._~+/-]+=*$/),
	expires_in: z.union([z.number(), z.string().regex(/^\d+$/)]).optional(),
	refresh_token: z.string().min(1).nullish()
});
const jwtClaims = z.object({ exp: z.number().int() });

export const storedTokens = z.object({
	accessToken: z.string(),
	refreshToken: z.string().optional()
});
export type AnafTokens = z.infer<typeof storedTokens>;

const fiscalId = z.string().regex(/^\d{1,13}$/);
const messageId = z.union([z.string().min(1), z.number().int()]).transform(String);
const message = z.object({
	data_creare: z.string().nullish(),
	detalii: z.string().nullish(),
	id: messageId,
	tip: z.string().nullish()
});
const anafResponse = z.object({ eroare: z.string().nullish() });
const messageList = anafResponse.extend({ mesaje: z.array(message).nullish() });
const paginatedMessages = messageList.extend({
	numar_total_pagini: z
		.union([z.number(), z.string().regex(/^\d+$/)])
		.transform(Number)
		.pipe(z.number().int().nonnegative())
		.nullish()
});
const oauthError = z.object({ error: z.string() });
const registryCif = z.union([z.number(), z.string()]).transform(Number);
const registryEntry = z.object({
	date_generale: z.object({
		adresa: z.string().nullish(),
		cui: registryCif,
		denumire: z.string().trim().min(1),
		nrRegCom: z.string().nullish()
	})
});
const registryResponse = z.object({
	found: z.array(registryEntry),
	notFound: z.array(registryCif)
});

const registryDate = new Intl.DateTimeFormat('sv-SE', {
	day: '2-digit',
	month: '2-digit',
	timeZone: 'Europe/Bucharest',
	year: 'numeric'
});

export const anafDownloadId = z.string().regex(/^\d{1,32}$/);

export function createAuthorizeUrl({ clientId, redirectUri }: AnafConfig, state: string) {
	const url = new URL(authorizeEndpoint);
	url.search = new URLSearchParams({
		client_id: clientId,
		redirect_uri: redirectUri,
		response_type: 'code',
		state,
		token_content_type: 'jwt'
	}).toString();
	return url;
}

export async function downloadMessage(
	accessToken: string,
	environment: AnafEnvironment,
	id: string,
	timeout = 60_000
) {
	const url = efacturaUrl(environment, 'descarcare', { id });
	const response = await fetchAnaf(
		url,
		{ headers: bearer(accessToken, 'application/zip, application/octet-stream, application/json') },
		timeout
	);
	if (response.status !== 200 || !response.body) {
		await response.body?.cancel();
		throw new AnafApiError('response');
	}
	const { body, isZip } = await inspectArchive(response.body);
	if (isZip) return body;

	const payload = await readText(body, 64 * 1024);
	const detail = anafResponse.safeParse(parseJson(payload)).data?.eroare;
	if (detail) {
		const reason = normalizeDetail(detail);
		if (/nu mai poate fi descarcat/i.test(reason)) throw new AnafApiError('document_expired');
		if (isForbidden(reason)) throw new AnafApiError('forbidden');
	}
	throw new AnafApiError('response');
}

export async function exchangeCode(
	{ clientId, clientSecret, redirectUri }: AnafConfig,
	code: string
) {
	return requestToken(
		{ clientId, clientSecret },
		{
			code,
			grant_type: 'authorization_code',
			redirect_uri: redirectUri,
			token_content_type: 'jwt'
		}
	);
}

export function invoiceDirection(type: null | string | undefined) {
	if (!type) return;
	const normalized = normalizeDetail(type).toUpperCase();
	if (normalized === 'FACTURA PRIMITA') return 'received' as const;
	if (normalized === 'FACTURA TRIMISA') return 'sent' as const;
}

export async function listMessagePage(
	accessToken: string,
	environment: AnafEnvironment,
	cif: string,
	startTime: number,
	endTime: number,
	page: number,
	timeout?: number
) {
	const url = efacturaUrl(environment, 'listaMesajePaginatieFactura', {
		cif,
		endTime: String(endTime),
		pagina: String(page),
		startTime: String(startTime)
	});
	const result = paginatedMessages.safeParse(
		parseJson(
			await requestAnaf(
				url,
				{ headers: bearer(accessToken, 'application/json') },
				1024 * 1024,
				timeout
			)
		)
	);
	if (!result.success) throw new AnafApiError('response');
	const totalPages = result.data.numar_total_pagini;
	if (totalPages === 0 && !result.data.eroare && !result.data.mesaje)
		return { hasMore: false, messages: [] };
	const messages = checkedMessages(result.data);
	if (messages.length && (totalPages == null || page > totalPages))
		throw new AnafApiError('response');
	return { hasMore: page < (totalPages ?? 0), messages };
}

export async function listMessages(accessToken: string, environment: AnafEnvironment, cif: string) {
	const url = efacturaUrl(environment, 'listaMesajeFactura', { cif, zile: String(anafListDays) });
	const payload = await requestAnaf(
		url,
		{ headers: bearer(accessToken, 'application/json') },
		1024 * 1024
	);
	const result = messageList.safeParse(parseJson(payload));
	if (!result.success) throw new AnafApiError('response');
	return checkedMessages(result.data);
}

export async function lookupTaxpayer(cif: string, date = new Date()) {
	const number = Number(cif);
	const payload = await requestAnaf(
		registryEndpoint,
		{
			body: JSON.stringify([{ cui: number, data: registryDate.format(date) }]),
			headers: { accept: 'application/json', 'content-type': 'application/json' },
			method: 'POST'
		},
		64 * 1024
	);
	const result = registryResponse.safeParse(parseJson(payload));
	if (!result.success) throw new AnafApiError('response');
	const entry = result.data.found.find(
		({ date_generale }) => date_generale.cui === number
	)?.date_generale;
	if (entry)
		return {
			address: entry.adresa?.trim() || null,
			name: entry.denumire,
			registrationNumber: entry.nrRegCom?.trim() || null
		};
	if (!result.data.notFound.includes(number)) throw new AnafApiError('response');
}

export function normalizeCif(input: unknown) {
	if (typeof input !== 'string') return;
	return fiscalId.safeParse(input.trim().replace(/^RO\s*/i, '')).data;
}

export function normalizeEntityCif(input: unknown) {
	return normalizeCif(input)?.replace(/^0+/, '') || undefined;
}

export function refreshAccessToken(
	config: Pick<AnafConfig, 'clientId' | 'clientSecret'>,
	refreshToken: string
) {
	return requestToken(
		config,
		{ grant_type: 'refresh_token', refresh_token: refreshToken },
		refreshToken
	);
}

export async function testConnection(accessToken: string) {
	const payload = await requestAnaf(helloEndpoint, { headers: bearer(accessToken) }, 64 * 1024);
	// This endpoint can echo request headers, including Authorization.
	if (!/^\s*Hello,\s*"?Solivra\b/i.test(payload)) throw new AnafApiError('response');
}

function bearer(accessToken: string, accept = 'text/plain') {
	return { accept, authorization: `Bearer ${accessToken}` };
}

function checkedMessages({ eroare, mesaje }: z.infer<typeof messageList>) {
	if (eroare) {
		const reason = normalizeDetail(eroare);
		if (/^Nu exista mesaje (?:in ultimele \d+ zile|in intervalul selectat)\.?$/i.test(reason))
			return [];
		if (isForbidden(reason)) throw new AnafApiError('forbidden');
		throw new AnafApiError('response');
	}
	if (!mesaje) throw new AnafApiError('response');
	return [...new Map(mesaje.map((entry) => [entry.id, entry])).values()];
}

function efacturaUrl(
	environment: AnafEnvironment,
	operation: 'descarcare' | 'listaMesajeFactura' | 'listaMesajePaginatieFactura',
	params: Record<string, string>
) {
	const url = new URL(`https://api.anaf.ro/${environment}/FCTEL/rest/${operation}`);
	url.search = new URLSearchParams(params).toString();
	return url;
}

async function fetchAnaf(url: string | URL, init: RequestInit, timeout = 15_000) {
	const response = await fetchWithTimeout(url, init, timeout);
	if (!response.ok) {
		await response.body?.cancel();
		throw unsuccessfulResponse(response.status);
	}
	return response;
}

async function fetchWithTimeout(url: string | URL, init: RequestInit, timeout = 15_000) {
	try {
		return await fetch(url, {
			...init,
			redirect: 'manual',
			signal: AbortSignal.timeout(timeout)
		});
	} catch {
		throw new AnafApiError('unavailable');
	}
}

function formEncode(value: string) {
	return new URLSearchParams({ v: value }).toString().slice(2);
}

async function inspectArchive(source: ReadableStream<Uint8Array>) {
	const reader = source.getReader();
	const prefix = new Uint8Array(4);
	const chunks: Uint8Array[] = [];
	let bytes = 0;
	try {
		while (bytes < prefix.length) {
			const chunk = await reader.read();
			if (chunk.done) throw new AnafApiError('response');
			const head = chunk.value.subarray(0, prefix.length - bytes);
			if (!head.length) continue;
			prefix.set(head, bytes);
			bytes += head.length;
			chunks.push(chunk.value);
		}
	} catch (error) {
		reader.releaseLock();
		if (error instanceof AnafApiError) throw error;
		throw new AnafApiError('unavailable');
	}

	const body = new ReadableStream<Uint8Array>({
		async cancel(reason) {
			try {
				await reader.cancel(reason);
			} finally {
				reader.releaseLock();
			}
		},
		async pull(controller) {
			try {
				const chunk = await reader.read();
				if (chunk.done) {
					reader.releaseLock();
					controller.close();
				} else {
					controller.enqueue(chunk.value);
				}
			} catch (error) {
				reader.releaseLock();
				controller.error(error);
			}
		},
		start(controller) {
			for (const chunk of chunks) controller.enqueue(chunk);
		}
	});
	return {
		body,
		isZip: prefix[0] === 0x50 && prefix[1] === 0x4b && prefix[2] === 3 && prefix[3] === 4
	};
}

function isForbidden(reason: string) {
	return /drept.*(?:SPV|CIF)|(?:nu|fara).*drept.*(?:descarca|acces)/i.test(reason);
}

function normalizeDetail(detail: string) {
	return detail
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.trim();
}

function parseJson(payload: string): unknown {
	try {
		return JSON.parse(payload);
	} catch {
		return undefined;
	}
}

async function readText(body: null | ReadableStream<Uint8Array>, maxBytes: number) {
	if (!body) throw new AnafApiError('response');
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let bytes = 0;
	let text = '';
	try {
		while (true) {
			const chunk = await reader.read();
			if (chunk.done) return text + decoder.decode();
			bytes += chunk.value.byteLength;
			if (bytes > maxBytes) {
				await reader.cancel();
				throw new AnafApiError('response');
			}
			text += decoder.decode(chunk.value, { stream: true });
		}
	} catch (error) {
		if (error instanceof AnafApiError) throw error;
		throw new AnafApiError('unavailable');
	} finally {
		reader.releaseLock();
	}
}

async function requestAnaf(
	url: string | URL,
	init: RequestInit,
	maxBytes: number,
	timeout?: number
) {
	const response = await fetchAnaf(url, init, timeout);
	return readText(response.body, maxBytes);
}

async function requestToken(
	{ clientId, clientSecret }: Pick<AnafConfig, 'clientId' | 'clientSecret'>,
	params: Record<string, string>,
	previousRefreshToken?: string
) {
	const basic = Buffer.from(`${formEncode(clientId)}:${formEncode(clientSecret)}`).toString(
		'base64'
	);
	const response = await fetchWithTimeout(tokenEndpoint, {
		body: new URLSearchParams(params),
		headers: { accept: 'application/json', authorization: `Basic ${basic}` },
		method: 'POST'
	});
	if (!response.ok && response.status !== 400 && response.status !== 401) {
		await response.body?.cancel();
		throw unsuccessfulResponse(response.status);
	}
	const payload = parseJson(await readText(response.body, 64 * 1024));
	const code = oauthError.safeParse(payload).data?.error;
	if (previousRefreshToken && (code === 'invalid_grant' || code === 'invalid_token'))
		throw new AnafApiError('token_rejected');
	if (!response.ok) {
		throw new AnafApiError('response');
	}
	const result = tokenSchema.safeParse(payload);
	if (!result.success) throw new AnafApiError('response');
	const {
		access_token: accessToken,
		expires_in: expiresIn,
		refresh_token: refreshToken
	} = result.data;
	const now = Date.now();
	const [, claims] = accessToken.split('.');
	const jwtExpiration = claims
		? jwtClaims.safeParse(parseJson(Buffer.from(claims, 'base64url').toString('utf8'))).data?.exp
		: undefined;
	const expirations = [Number(jwtExpiration) * 1000, now + Number(expiresIn) * 1000];
	const expiresAt = new Date(Math.min(...expirations.filter(Number.isFinite)));
	if (!(expiresAt.getTime() > now)) throw new AnafApiError('response');
	return { expiresAt, tokens: { accessToken, refreshToken: refreshToken ?? previousRefreshToken } };
}

function unsuccessfulResponse(status: number) {
	if (status === 401) return new AnafApiError('token_rejected');
	if (status === 403) return new AnafApiError('forbidden');
	if (status === 429) return new AnafApiError('rate_limit');
	if (status >= 500) return new AnafApiError('unavailable');
	return new AnafApiError('response');
}
