import { VAPID_PRIVATE_KEY, VAPID_SUBJECT } from '$app/env/private';
import { PUBLIC_VAPID_KEY } from '$app/env/public';

import { readPushConfig } from './config.js';

export function getPushConfig() {
	return readPushConfig({ PUBLIC_VAPID_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT });
}
