import type { PushSubscription } from 'web-push';

import { VAPID_PRIVATE_KEY, VAPID_SUBJECT } from '$app/env/private';
import { PUBLIC_VAPID_KEY } from '$app/env/public';
import { generateRequestDetails } from 'web-push';

export async function sendWebPush(
	subscription: PushSubscription,
	notification: { body?: string; path?: string; title: string }
) {
	if (!VAPID_PRIVATE_KEY || !VAPID_SUBJECT || !PUBLIC_VAPID_KEY) {
		throw new Error('Web Push requires VAPID_PRIVATE_KEY, VAPID_SUBJECT and PUBLIC_VAPID_KEY');
	}

	if (new URL(subscription.endpoint).protocol !== 'https:') {
		throw new TypeError('Web Push subscriptions require an HTTPS endpoint');
	}

	const { body, endpoint, headers, method } = generateRequestDetails(
		subscription,
		JSON.stringify(notification),
		{
			TTL: 300,
			vapidDetails: {
				privateKey: VAPID_PRIVATE_KEY,
				publicKey: PUBLIC_VAPID_KEY,
				subject: VAPID_SUBJECT
			}
		}
	);
	const response = await fetch(endpoint, {
		body: Uint8Array.from(body),
		headers,
		method,
		redirect: 'manual',
		signal: AbortSignal.timeout(10_000)
	});
	await response.body?.cancel();
	return response.status;
}
