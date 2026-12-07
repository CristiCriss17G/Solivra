import { and, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { Buffer } from 'node:buffer';

import { anafAuthorization, anafConnection } from '../db/anaf.schema.js';
import { createDb } from '../db/index.js';
import {
	AnafApiError,
	type AnafConfig,
	type AnafTokens,
	refreshAccessToken,
	storedTokens
} from './client.js';

const encoder = new TextEncoder();
const stateLifetimeMs = 10 * 60 * 1000;

export type AnafRequest = <T>(operation: (accessToken: string) => Promise<T>) => Promise<T>;
type Connection = typeof anafConnection.$inferSelect;
type ConnectionConfig = { clientId: string; encryptionKey: string };
type RefreshConfig = ConnectionConfig & Pick<AnafConfig, 'clientSecret'>;

export async function beginAuthorization(binding: D1Database, sessionId: string, clientId: string) {
	const state = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
	const values = {
		clientId,
		expiresAt: new Date(Date.now() + stateLifetimeMs),
		stateHash: await hashState(state)
	};
	await createDb(binding)
		.insert(anafAuthorization)
		.values({ sessionId, ...values })
		.onConflictDoUpdate({ set: values, target: anafAuthorization.sessionId });
	return state;
}

export async function consumeAuthorization(
	binding: D1Database,
	sessionId: string,
	clientId: string,
	state: string
) {
	if (!/^[\w-]{43}$/.test(state)) return false;
	const result = await createDb(binding)
		.delete(anafAuthorization)
		.where(
			and(
				eq(anafAuthorization.sessionId, sessionId),
				eq(anafAuthorization.clientId, clientId),
				eq(anafAuthorization.stateHash, await hashState(state)),
				gt(anafAuthorization.expiresAt, new Date())
			)
		)
		.returning({ sessionId: anafAuthorization.sessionId });
	return result.length === 1;
}

export function createAnafRequest(
	binding: D1Database,
	userId: string,
	config: RefreshConfig
): AnafRequest {
	let token: Awaited<ReturnType<typeof getUsableToken>> | undefined;
	return async function request<T>(operation: (accessToken: string) => Promise<T>) {
		if (!token || token.expiresAt <= new Date())
			token = await getUsableToken(binding, userId, config);
		try {
			return await operation(token.accessToken);
		} catch (error) {
			if (!(error instanceof AnafApiError) || error.reason !== 'token_rejected') throw error;
		}
		token = await getUsableToken(binding, userId, config, token.accessToken);
		try {
			return await operation(token.accessToken);
		} catch (error) {
			if (error instanceof AnafApiError && error.reason === 'token_rejected') {
				await markReconnect(binding, userId, config.clientId, token.encryptedTokens);
				token = undefined;
			}
			throw error;
		}
	};
}

export async function getConnectionStatus(
	binding: D1Database,
	userId: string,
	config: ConnectionConfig
): Promise<'connected' | 'disconnected' | 'expired' | 'refreshable'> {
	const connection = await readConnection(binding, userId, config.clientId);
	if (!connection) return 'disconnected';
	if (connection.reconnectRequired) return 'expired';
	if (connection.expiresAt > new Date()) return 'connected';
	return (await decryptTokens(connection, config.encryptionKey))?.refreshToken
		? 'refreshable'
		: 'expired';
}

export async function saveConnection(
	binding: D1Database,
	userId: string,
	config: ConnectionConfig,
	{ expiresAt, tokens }: { expiresAt: Date; tokens: AnafTokens }
) {
	const encryptedTokens = await encryptTokens(userId, config, tokens);
	const values = {
		clientId: config.clientId,
		encryptedTokens,
		expiresAt,
		reconnectRequired: false,
		refreshLease: null,
		refreshUntil: null
	};
	await createDb(binding, { logQueries: false })
		.insert(anafConnection)
		.values({ userId, ...values })
		.onConflictDoUpdate({ set: values, target: anafConnection.userId });
}

function connectionFor(userId: string, clientId: string) {
	return and(eq(anafConnection.userId, userId), eq(anafConnection.clientId, clientId));
}

function connectionIdentity(userId: string, clientId: string) {
	return encoder.encode(JSON.stringify([userId, clientId]));
}

async function decryptTokens(
	{ clientId, encryptedTokens, userId }: Connection,
	encryptionKey: string
) {
	const [iv, encrypted] = encryptedTokens.split('.');
	if (!iv || !encrypted) return;
	try {
		const decrypted = await crypto.subtle.decrypt(
			{
				additionalData: connectionIdentity(userId, clientId),
				iv: Buffer.from(iv, 'base64url'),
				name: 'AES-GCM'
			},
			await importEncryptionKey(encryptionKey, 'decrypt'),
			Buffer.from(encrypted, 'base64url')
		);
		return storedTokens.safeParse(JSON.parse(new TextDecoder().decode(decrypted))).data;
	} catch {
		return undefined;
	}
}

async function encryptTokens(
	userId: string,
	{ clientId, encryptionKey }: ConnectionConfig,
	tokens: AnafTokens
) {
	const key = await importEncryptionKey(encryptionKey, 'encrypt');
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const encrypted = await crypto.subtle.encrypt(
		{ additionalData: connectionIdentity(userId, clientId), iv, name: 'AES-GCM' },
		key,
		encoder.encode(JSON.stringify(tokens))
	);
	return `${Buffer.from(iv).toString('base64url')}.${Buffer.from(encrypted).toString('base64url')}`;
}

async function getUsableToken(
	binding: D1Database,
	userId: string,
	config: RefreshConfig,
	rejectedToken?: string
) {
	const db = createDb(binding, { logQueries: false });
	for (let attempt = 0; attempt < 7; attempt++) {
		const connection = await readConnection(binding, userId, config.clientId);
		if (!connection || connection.reconnectRequired) throw new AnafApiError('token_rejected');
		const tokens = await decryptTokens(connection, config.encryptionKey);
		const now = new Date();
		if (tokens && tokens.accessToken !== rejectedToken && connection.expiresAt > now) {
			return {
				accessToken: tokens.accessToken,
				encryptedTokens: connection.encryptedTokens,
				expiresAt: connection.expiresAt
			};
		}
		if (!tokens?.refreshToken) {
			await markReconnect(binding, userId, config.clientId, connection.encryptedTokens);
			throw new AnafApiError('token_rejected');
		}
		const lease = crypto.randomUUID();
		const [claimed] = await db
			.update(anafConnection)
			.set({ refreshLease: lease, refreshUntil: new Date(now.getTime() + 30_000) })
			.where(
				and(
					connectionFor(userId, config.clientId),
					eq(anafConnection.encryptedTokens, connection.encryptedTokens),
					eq(anafConnection.reconnectRequired, false),
					or(isNull(anafConnection.refreshUntil), lte(anafConnection.refreshUntil, now))
				)
			)
			.returning({ id: anafConnection.userId });
		if (claimed) return renewConnection(db, userId, config, lease, tokens.refreshToken);
		await new Promise((resolve) => setTimeout(resolve, 125 * (attempt + 1)));
	}
	throw new AnafApiError('unavailable');
}

function hashState(state: string) {
	return crypto.subtle
		.digest('SHA-256', encoder.encode(state))
		.then((hash) => Buffer.from(hash).toString('base64url'));
}

function importEncryptionKey(encryptionKey: string, usage: 'decrypt' | 'encrypt') {
	return crypto.subtle.importKey('raw', Buffer.from(encryptionKey, 'base64url'), 'AES-GCM', false, [
		usage
	]);
}

async function markReconnect(
	binding: D1Database,
	userId: string,
	clientId: string,
	encryptedTokens: string
) {
	await createDb(binding, { logQueries: false })
		.update(anafConnection)
		.set({ reconnectRequired: true })
		.where(
			and(
				connectionFor(userId, clientId),
				eq(anafConnection.encryptedTokens, encryptedTokens),
				isNull(anafConnection.refreshLease)
			)
		);
}

async function readConnection(binding: D1Database, userId: string, clientId: string) {
	const [connection] = await createDb(binding, { logQueries: false })
		.select()
		.from(anafConnection)
		.where(connectionFor(userId, clientId))
		.limit(1);
	return connection;
}

async function renewConnection(
	db: ReturnType<typeof createDb>,
	userId: string,
	config: RefreshConfig,
	lease: string,
	refreshToken: string
) {
	const owned = and(connectionFor(userId, config.clientId), eq(anafConnection.refreshLease, lease));
	try {
		const { expiresAt, tokens } = await refreshAccessToken(config, refreshToken);
		const encryptedTokens = await encryptTokens(userId, config, tokens);
		const [updated] = await db
			.update(anafConnection)
			.set({
				encryptedTokens,
				expiresAt,
				reconnectRequired: false,
				refreshLease: null,
				refreshUntil: null
			})
			.where(owned)
			.returning({ id: anafConnection.userId });
		if (!updated) throw new AnafApiError('unavailable');
		return { accessToken: tokens.accessToken, encryptedTokens, expiresAt };
	} catch (error) {
		const reconnectRequired = error instanceof AnafApiError && error.reason === 'token_rejected';
		await db
			.update(anafConnection)
			.set({ reconnectRequired, refreshLease: null, refreshUntil: null })
			.where(owned);
		throw error;
	}
}
