import { z } from 'zod';

export const pushEndpoint = z.string().max(2048).refine(allowedEndpoint);

export const browserSubscription = z.object({
	endpoint: pushEndpoint,
	keys: z.object({
		auth: z.base64url().length(22),
		p256dh: z.base64url().length(87).startsWith('B')
	})
});

export type BrowserSubscription = z.infer<typeof browserSubscription>;

function allowedEndpoint(value: string) {
	const url = URL.parse(value);
	if (
		!url ||
		url.protocol !== 'https:' ||
		url.username ||
		url.password ||
		url.port ||
		url.hash ||
		url.pathname === '/'
	)
		return false;
	const host = url.hostname;
	return (
		host === 'fcm.googleapis.com' ||
		host === 'android.googleapis.com' ||
		host === 'updates.push.services.mozilla.com' ||
		host.endsWith('.push.apple.com') ||
		host.endsWith('.notify.windows.com')
	);
}
