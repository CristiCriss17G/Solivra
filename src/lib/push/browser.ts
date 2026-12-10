import { resolve } from '$app/paths';

type DeviceAction =
	| { action: 'disable' | 'status'; endpoint: string }
	| { action: 'enable'; subscription: PushSubscriptionJSON };

export async function changePushDevice(action: DeviceAction) {
	const response = await fetch(resolve('/api/account/push'), {
		body: JSON.stringify(action),
		headers: { 'content-type': 'application/json' },
		method: 'POST',
		signal: AbortSignal.timeout(8_000)
	});
	if (!response.ok) throw new Error('Push preference could not be updated');
	return response;
}

export async function disablePushOnSignOut() {
	if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
	const registration = await navigator.serviceWorker.getRegistration();
	const subscription = await registration?.pushManager.getSubscription();
	if (!subscription) return;
	try {
		await changePushDevice({ action: 'disable', endpoint: subscription.endpoint });
	} finally {
		await subscription.unsubscribe();
	}
}

export function vapidKey(value: string) {
	const encoded = value.replaceAll('-', '+').replaceAll('_', '/').padEnd(88, '=');
	return Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0));
}
