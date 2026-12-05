import { SIDEBAR_COOKIE_NAME } from '#lib/components/ui/sidebar/constants.js';

import type { LayoutServerLoad } from './$types';

export function load({ cookies, route, setHeaders }: Parameters<LayoutServerLoad>[0]) {
	if (route.id !== '/account') setHeaders({ 'cache-control': 'private, no-store' });
	return { sidebarOpen: cookies.get(SIDEBAR_COOKIE_NAME) !== 'false' };
}
