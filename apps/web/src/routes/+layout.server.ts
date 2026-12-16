import { SIDEBAR_COOKIE_NAME } from '@repo/svelte-components/sidebar/constants';

import { isAdmin, isApproved } from '#lib/server/auth/access.js';

import type { LayoutServerLoad } from './$types';

export function load({ cookies, locals, route, setHeaders }: Parameters<LayoutServerLoad>[0]) {
	if (route.id !== '/account' && route.id !== '/oauth/consent')
		setHeaders({ 'cache-control': 'private, no-store' });
	return {
		canAccessApp: isApproved(locals.user),
		canManageUsers: isAdmin(locals.user),
		sidebarOpen: cookies.get(SIDEBAR_COOKIE_NAME) !== 'false'
	};
}
