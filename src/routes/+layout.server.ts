import { SIDEBAR_COOKIE_NAME } from '#lib/components/ui/sidebar/constants.js';

import type { LayoutServerLoad } from './$types';

export function load({ cookies }: Parameters<LayoutServerLoad>[0]) {
	return { sidebarOpen: cookies.get(SIDEBAR_COOKIE_NAME) !== 'false' };
}
