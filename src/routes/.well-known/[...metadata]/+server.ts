import type { RequestHandler } from './$types';

export function GET({ locals, request, url }: Parameters<RequestHandler>[0]) {
	const { auth } = locals;
	if (!auth || url.origin !== auth.options.baseURL) return new Response(null, { status: 404 });
	return auth.handler(request);
}

export const HEAD = GET;
