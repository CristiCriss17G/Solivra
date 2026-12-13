import type { CimdOptions } from '@better-auth/cimd';

import { cimd } from '@better-auth/cimd';
import { mcp } from '@better-auth/mcp';
import { jwt } from 'better-auth/plugins';

import { invoiceReadScope, mcpReadScope } from '#lib/auth/oauth.js';

const metadataUrls = new Set([
	'https://chatgpt.com/oauth/codex/client.json',
	'https://claude.ai/oauth/claude-code-client-metadata',
	'https://claude.ai/oauth/mcp-oauth-client-metadata'
]);

type FetchMetadata = CimdOptions['fetchClientMetadataResource'];

export function createOAuthPlugins(origin: string, schemaOnly: boolean) {
	const resource = mcpResource(origin);
	const api = invoiceApiResource(origin);
	const provider = mcp({
		allowDynamicClientRegistration: true,
		allowPublicClientPrelogin: true,
		allowUnauthenticatedClientRegistration: true,
		cachedResources: new Set([api, resource]),
		clientPrivileges: ({ user }) =>
			user?.role === 'admin' && Boolean(user.approvedAt) && !user.banned,
		clientRegistrationAllowedScopes: [invoiceReadScope, mcpReadScope, 'offline_access'],
		clientRegistrationDefaultApplicationType: 'infer',
		clientRegistrationDefaultScopes: [invoiceReadScope],
		clientRegistrationRequirePKCE: true,
		consentPage: '/oauth/consent',
		grantTypes: ['authorization_code', 'client_credentials', 'refresh_token'],
		loginPage: '/account',
		rateLimit: { register: { max: 5, window: 60 } },
		resource,
		resources: [
			{ accessTokenTtl: 600, allowedScopes: [invoiceReadScope], identifier: api },
			{ allowedScopes: [invoiceReadScope, mcpReadScope, 'offline_access'], identifier: resource }
		],
		scopes: [invoiceReadScope, mcpReadScope, 'offline_access']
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

export function invoiceApiResource(origin: string) {
	return new URL('/api/v1', origin).href;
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
