import { buildPushPayload } from '@block65/webcrypto-web-push';

import type { PushConfig } from './config.js';
import type { BrowserSubscription } from './subscription.js';

import { pushEndpoint } from './subscription.js';

export async function sendWebPush(
	config: PushConfig,
	subscription: BrowserSubscription,
	notification: { body?: string; path?: string; title: string }
) {
	if (!pushEndpoint.safeParse(subscription.endpoint).success) {
		throw new TypeError('Invalid Web Push endpoint');
	}

	const request = await buildPushPayload(
		{ data: JSON.stringify(notification), options: { topic: 'solivra-invoices', ttl: 3600 } },
		{ ...subscription, expirationTime: null },
		config
	);
	const response = await fetch(subscription.endpoint, {
		...request,
		redirect: 'manual',
		signal: AbortSignal.timeout(10_000)
	});
	await response.body?.cancel();
	return response.status;
}
