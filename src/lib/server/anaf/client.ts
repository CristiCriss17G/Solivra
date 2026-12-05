import { Buffer } from 'node:buffer';
import { z } from 'zod';

import logger from '../observability/logger';

const authorizeEndpoint = 'https://logincert.anaf.ro/anaf-oauth2/v1/authorize';
const tokenEndpoint = 'https://logincert.anaf.ro/anaf-oauth2/v1/token';
const helloEndpoint = 'https://api.anaf.ro/TestOauth/jaxrs/hello?name=Solivra';
const listEndpoint = 'https://api.anaf.ro/test/FCTEL/rest/listaMesajeFactura';

export type AnafApiFailure =
	| 'forbidden'
	| 'rate_limit'
	| 'response'
	| 'token_rejected'
	| 'unavailable';

export type AnafConfig = { clientId: string; clientSecret: string; redirectUri: string };

export class AnafApiError extends Error {
	constructor(readonly reason: AnafApiFailure) {
		super('ANAF request failed');
	}
}

const tokenSchema = z.object({
	access_token: z.string().regex(/^[A-Za-z0-9._~+/-]+=*$/),
	expires_in: z.union([z.number(), z.string().regex(/^\d+$/)]).optional(),
	refresh_token: z.string().min(1).optional()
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
const messageList = z.object({ eroare: z.string().nullish(), mesaje: z.array(message).nullish() });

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

export async function exchangeCode(
	{ clientId, clientSecret, redirectUri }: AnafConfig,
	code: string
) {
	const basic = Buffer.from(`${formEncode(clientId)}:${formEncode(clientSecret)}`).toString(
		'base64'
	);
	const payload = await requestAnaf(
		tokenEndpoint,
		{
			body: new URLSearchParams({
				code,
				grant_type: 'authorization_code',
				redirect_uri: redirectUri,
				token_content_type: 'jwt'
			}),
			headers: { accept: 'application/json', authorization: `Basic ${basic}` },
			method: 'POST'
		},
		64 * 1024
	);
	const result = tokenSchema.safeParse(parseJson(payload));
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
	return { expiresAt, tokens: { accessToken, refreshToken } };
}

export async function listMessages(accessToken: string, cif: string) {
	const url = new URL(listEndpoint);
	url.search = new URLSearchParams({ cif, zile: '30' }).toString();
	const payload = await requestAnaf(
		url,
		{ headers: bearer(accessToken, 'application/json') },
		1024 * 1024
	);
	logger.debug(payload);
	const result = messageList.safeParse(parseJson(payload));
	if (!result.success) throw new AnafApiError('response');

	const { eroare, mesaje } = result.data;
	if (eroare) {
		const reason = eroare
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '')
			.trim();
		if (/^Nu exista mesaje (?:in ultimele \d+ zile|in intervalul selectat)\.?$/i.test(reason))
			return [];
		if (/drept.*SPV|drept.*CIF/i.test(reason)) throw new AnafApiError('forbidden');
		throw new AnafApiError('response');
	}
	if (!mesaje) throw new AnafApiError('response');
	return [...new Map(mesaje.map((entry) => [entry.id, entry])).values()];
}

export function normalizeCif(input: unknown) {
	if (typeof input !== 'string') return;
	return fiscalId.safeParse(input.trim().replace(/^RO\s*/i, '')).data;
}

export async function testConnection(accessToken: string) {
	const payload = await requestAnaf(helloEndpoint, { headers: bearer(accessToken) }, 64 * 1024);
	// This endpoint can echo request headers, including Authorization.
	if (!/^\s*Hello,\s*"?Solivra\b/i.test(payload)) throw new AnafApiError('response');
}

function bearer(accessToken: string, accept = 'text/plain') {
	return { accept, authorization: `Bearer ${accessToken}` };
}

function formEncode(value: string) {
	return new URLSearchParams({ v: value }).toString().slice(2);
}

function parseJson(payload: string): unknown {
	try {
		return JSON.parse(payload);
	} catch {
		return undefined;
	}
}

async function readText(response: Response, maxBytes: number) {
	if (!response.body) throw new AnafApiError('response');
	const reader = response.body.getReader();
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
	} finally {
		reader.releaseLock();
	}
}

async function requestAnaf(url: string | URL, init: RequestInit, maxBytes: number) {
	try {
		const response = await fetch(url, {
			...init,
			redirect: 'manual',
			signal: AbortSignal.timeout(15_000)
		});
		if (response.ok) return await readText(response, maxBytes);
		await response.body?.cancel();
		if (response.status === 401) throw new AnafApiError('token_rejected');
		if (response.status === 403) throw new AnafApiError('forbidden');
		if (response.status === 429) throw new AnafApiError('rate_limit');
		if (response.status >= 500) throw new AnafApiError('unavailable');
		throw new AnafApiError('response');
	} catch (error) {
		if (error instanceof AnafApiError) throw error;
		throw new AnafApiError('unavailable');
	}
}
