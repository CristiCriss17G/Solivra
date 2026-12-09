import type { CimdOptions } from '@better-auth/cimd';

import { cimd } from '@better-auth/cimd';
import { mcp } from '@better-auth/mcp';
import { jwt } from 'better-auth/plugins';

import { mcpReadScope } from '#lib/auth/oauth.js';

const metadataUrls = new Set([
	'https://chatgpt.com/oauth/codex/client.json',
	'https://claude.ai/oauth/claude-code-client-metadata',
	'https://claude.ai/oauth/mcp-oauth-client-metadata'
]);

type FetchMetadata = CimdOptions['fetchClientMetadataResource'];

export function createOAuthPlugins(origin: string, schemaOnly: boolean) {
	const resource = mcpResource(origin);
	const provider = mcp({
		allowDynamicClientRegistration: true,
		allowPublicClientPrelogin: true,
		allowUnauthenticatedClientRegistration: true,
		cachedResources: new Set([resource]),
		clientRegistrationAllowedScopes: [mcpReadScope, 'offline_access'],
		clientRegistrationDefaultScopes: [mcpReadScope],
		clientRegistrationRequirePKCE: true,
		consentPage: '/oauth/consent',
		grantTypes: ['authorization_code', 'refresh_token'],
		loginPage: '/account',
		rateLimit: { register: { max: 5, window: 60 } },
		resource,
		scopes: [mcpReadScope, 'offline_access']
	});
	if (schemaOnly) Reflect.deleteProperty(provider, 'init');

	return [
		jwt({ disableSettingJwtHeader: true }),
		provider,
		cimd({
			fetchClientMetadataResource: fetchClientMetadata,
			isMetadataDocumentUrlAllowed: isTrustedMetadataUrl,
			metadataProfile: 'mcp-2026-07-28'
		})
	] as const;
}

export function mcpResource(origin: string) {
	return new URL('/mcp', origin).href;
}

async function fetchClientMetadata(
	input: Parameters<FetchMetadata>[0],
	init?: Parameters<FetchMetadata>[1]
) {
	const request = new Request(input, { ...init, redirect: 'manual' });
	if (!isTrustedMetadataUrl(request.url))
		throw new TypeError('Untrusted OAuth client metadata URL');
	return fetch(request);
}

function isTrustedMetadataUrl(url: string) {
	return metadataUrls.has(url);
}
