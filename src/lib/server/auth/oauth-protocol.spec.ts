import { expect, test } from 'vitest';

import { rejectCrossOriginForm, withoutMachineCookies } from './oauth-protocol.js';

const origin = 'https://app.example.com';

function formRequest(path: string, from?: string) {
	const headers = new Headers({ cookie: 'fixture=1' });
	if (from) headers.set('origin', from);
	return new Request(origin + path, {
		body: new URLSearchParams({ example: 'value' }),
		headers,
		method: 'POST'
	});
}

test('retains the browser form origin check on consent and sibling auth routes', () => {
	expect(rejectCrossOriginForm(formRequest('/oauth/consent', origin))).toBeUndefined();
	expect(rejectCrossOriginForm(formRequest('/oauth/consent'))?.status).toBe(403);
	expect(rejectCrossOriginForm(formRequest('/api/auth/oauth2/token/other'))?.status).toBe(403);
	expect(
		rejectCrossOriginForm(formRequest('/api/auth/oauth2/token', 'https://other.example.com'))
			?.status
	).toBe(403);
});

test('accepts originless OAuth exchange and strips its cookies before auth', () => {
	const request = formRequest('/api/auth/oauth2/token');
	expect(rejectCrossOriginForm(request)).toBeUndefined();
	const protocolRequest = withoutMachineCookies(request);
	expect(protocolRequest.headers.has('cookie')).toBe(false);
	expect(request.headers.has('cookie')).toBe(true);
	const consent = formRequest('/oauth/consent', origin);
	expect(withoutMachineCookies(consent)).toBe(consent);
});
