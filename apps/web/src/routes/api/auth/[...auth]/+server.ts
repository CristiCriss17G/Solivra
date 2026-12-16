import type { RequestHandler } from './$types';

function handleAuth({ locals, params, request, url }: Parameters<RequestHandler>[0]) {
	if (params.auth?.startsWith('admin/') || params.auth?.startsWith('reset-password/'))
		return new Response(null, { status: 404 });
	if (url.origin !== locals.auth.options.baseURL) {
		return new Response('Request origin does not match ORIGIN.', { status: 400 });
	}
	return locals.auth.handler(request);
}

export const GET = handleAuth;
export const POST = handleAuth;
