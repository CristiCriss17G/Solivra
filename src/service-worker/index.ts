import { version } from '$app/env';
import { immutable } from '$app/manifest';
import { self as worker } from '$app/service-worker';

const prefix = 'solivra-assets-';
const cacheName = prefix + version;
const offline = 'offline.html';
const assets = [
	...immutable.map(({ path }) => path.replace(/^\//, '')),
	'offline.html',
	'manifest.webmanifest',
	'icons/solivra-192.png',
	'icons/solivra-512.png'
];
const assetUrls = assets.map((path) => new URL(path, worker.registration.scope).href);
const staticAssets = new Set(assetUrls);
const offlineUrl = new URL(offline, worker.registration.scope).href;

worker.addEventListener('install', (event) => {
	event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assetUrls)));
});

worker.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then(async (keys) => {
			await Promise.all(
				keys
					.filter((key) => key.startsWith(prefix) && key !== cacheName)
					.map((key) => caches.delete(key))
			);
			await worker.clients.claim();
		})
	);
});

async function offlineResponse() {
	const cache = await caches.open(cacheName);
	const fallback = await cache.match(offlineUrl);
	return fallback
		? new Response(fallback.body, { headers: fallback.headers, status: 503 })
		: Response.error();
}

worker.addEventListener('fetch', (event) => {
	const request = event.request;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== worker.location.origin) return;

	if (request.mode === 'navigate') {
		event.respondWith(fetch(request).catch(offlineResponse));
	} else if (staticAssets.has(url.href)) {
		event.respondWith(
			caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request))
		);
	}
});

function notificationUrl(path: unknown) {
	const home = new URL(worker.registration.scope);
	if (typeof path !== 'string' || !path.startsWith('/')) return home;
	try {
		const url = new URL(path, home);
		return url.origin === home.origin ? url : home;
	} catch {
		return home;
	}
}

worker.addEventListener('push', (event) => {
	let payload: null | { body?: unknown; path?: unknown; title?: unknown } = null;
	try {
		payload = event.data?.json() ?? null;
	} catch {
		// A push without a usable payload still produces a visible notification.
	}
	const target = notificationUrl(payload?.path);
	event.waitUntil(
		worker.registration.showNotification(
			typeof payload?.title === 'string' && payload.title ? payload.title : 'Solivra',
			{
				body: typeof payload?.body === 'string' ? payload.body : undefined,
				data: { path: target.pathname + target.search + target.hash },
				icon: new URL('icons/solivra-192.png', worker.registration.scope).href
			}
		)
	);
});

worker.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const target = notificationUrl(event.notification.data?.path);
	event.waitUntil(
		worker.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then(async (clients) => {
			const matching = clients.find((client) => client.url === target.href);
			if (matching) await matching.focus();
			else await worker.clients.openWindow(target.href);
		})
	);
});
