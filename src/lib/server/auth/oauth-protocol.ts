const machineOAuthPosts = new Set(['/api/auth/oauth2/register', '/api/auth/oauth2/token']);
const formMethods = new Set(['DELETE', 'PATCH', 'POST', 'PUT']);
const formTypes = new Set([
	'application/x-sveltekit-formdata',
	'application/x-www-form-urlencoded',
	'multipart/form-data',
	'text/ping',
	'text/plain'
]);

export function isMachineOAuthPost(request: Request) {
	return request.method === 'POST' && machineOAuthPosts.has(new URL(request.url).pathname);
}

export function rejectCrossOriginForm(request: Request) {
	const origin = request.headers.get('origin');
	if (origin === new URL(request.url).origin || !formMethods.has(request.method)) return;
	if (origin === null && isMachineOAuthPost(request)) return;

	const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
	if (!type || formTypes.has(type)) {
		return new Response('Cross-site form submissions are forbidden', { status: 403 });
	}
}

export function withoutMachineCookies(request: Request) {
	if (!request.headers.has('cookie') || !isMachineOAuthPost(request)) return request;

	const headers = new Headers(request.headers);
	headers.delete('cookie');
	return new Request(request, { headers });
}
