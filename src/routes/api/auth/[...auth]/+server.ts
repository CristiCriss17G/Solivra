// The auth hook serves this route. Keep a route ID for logs and a fallback for disabled auth.
export function fallback() {
	return new Response(null, { status: 404 });
}
