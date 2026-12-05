import { and, eq, gt } from 'drizzle-orm';
import { Buffer } from 'node:buffer';

import { anafAuthorization, anafConnection } from '../db/anaf.schema.js';
import { createDb } from '../db/index.js';
import { type AnafTokens, storedTokens } from './client.js';

const encoder = new TextEncoder();
const stateLifetimeMs = 10 * 60 * 1000;

type ConnectionConfig = { clientId: string; encryptionKey: string };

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

export async function getAccessToken(
	binding: D1Database,
	userId: string,
	{ clientId, encryptionKey }: ConnectionConfig
) {
	const [connection] = await createDb(binding)
		.select({ encryptedTokens: anafConnection.encryptedTokens })
		.from(anafConnection)
		.where(and(connectionFor(userId, clientId), gt(anafConnection.expiresAt, new Date())))
		.limit(1);
	if (!connection) return;

	const [iv, encrypted] = connection.encryptedTokens.split('.');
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
		return storedTokens.safeParse(JSON.parse(new TextDecoder().decode(decrypted))).data
			?.accessToken;
	} catch {
		return undefined;
	}
}

export async function getConnectionStatus(
	binding: D1Database,
	userId: string,
	clientId: string
): Promise<'connected' | 'disconnected' | 'expired'> {
	const [connection] = await createDb(binding)
		.select({ expiresAt: anafConnection.expiresAt })
		.from(anafConnection)
		.where(connectionFor(userId, clientId))
		.limit(1);
	if (!connection) return 'disconnected';
	if (connection.expiresAt.getTime() <= Date.now()) return 'expired';
	return 'connected';
}

export async function saveConnection(
	binding: D1Database,
	userId: string,
	{ clientId, encryptionKey }: ConnectionConfig,
	{ expiresAt, tokens }: { expiresAt: Date; tokens: AnafTokens }
) {
	const key = await importEncryptionKey(encryptionKey, 'encrypt');
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const encrypted = await crypto.subtle.encrypt(
		{ additionalData: connectionIdentity(userId, clientId), iv, name: 'AES-GCM' },
		key,
		encoder.encode(JSON.stringify(tokens))
	);
	const encryptedTokens = `${Buffer.from(iv).toString('base64url')}.${Buffer.from(encrypted).toString('base64url')}`;
	const values = { clientId, encryptedTokens, expiresAt };
	await createDb(binding)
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
