import { createECDH, randomBytes } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { generateVAPIDKeys } from 'web-push';

import { sendWebPush } from './send.js';

const keys = vi.hoisted(() => ({ privateKey: '', publicKey: '' }));

vi.mock('$app/env/private', () => ({
	get VAPID_PRIVATE_KEY() {
		return keys.privateKey;
	},
	VAPID_SUBJECT: 'mailto:push@example.com'
}));

vi.mock('$app/env/public', () => ({
	get PUBLIC_VAPID_KEY() {
		return keys.publicKey;
	}
}));

afterEach(() => {
	vi.unstubAllGlobals();
});

test('sends an encrypted VAPID request and returns the push service status', async () => {
	Object.assign(keys, generateVAPIDKeys());
	const client = createECDH('prime256v1');
	const endpoint = 'https://push.example.com/subscription';
	const notification = { path: '/account', title: 'Example notification' };
	const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 410 }));
	vi.stubGlobal('fetch', fetchMock);

	const status = await sendWebPush(
		{
			endpoint,
			keys: {
				auth: randomBytes(16).toString('base64url'),
				p256dh: client.generateKeys().toString('base64url')
			}
		},
		notification
	);

	expect(status).toBe(410);
	const [target, request] = fetchMock.mock.calls[0];
	expect(target).toBe(endpoint);
	expect(request).toMatchObject({ method: 'POST', redirect: 'manual' });
	const headers = new Headers(request?.headers);
	expect(headers.get('authorization')).toMatch(/^vapid /i);
	expect(headers.get('content-encoding')).toBe('aes128gcm');
	expect(Buffer.from(request?.body as Uint8Array).includes(notification.title)).toBe(false);
});
