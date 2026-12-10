import { version } from '$app/env';
import { immutable } from '$app/manifest';
import { self as worker } from '$app/service-worker';

const prefix = 'solivra-assets-';
const cacheName = prefix + version;
const offline = 'offline.html';
const scope = new URL(worker.registration.scope);
const pushIcon = new URL('icons/solivra-192.png', scope).href;
const assets = [
	...immutable.map(({ path }) => path.replace(/^\//, '')),
	'offline.html',
	'manifest.webmanifest',
	'icons/solivra-192.png',
	'icons/solivra-512.png',
	'icons/solivra-maskable-512.png'
];
const staticAssets = new Set(assets.map((path) => new URL(path, scope).href));
const offlineUrl = new URL(offline, scope).href;

worker.addEventListener('install', (event) => {
	event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...staticAssets])));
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
	if (!fallback) return Response.error();
	const headers = new Headers(fallback.headers);
	headers.set('cache-control', 'no-store');
	return new Response(fallback.body, { headers, status: 503 });
}

worker.addEventListener('fetch', (event) => {
	const request = event.request;
	const url = new URL(request.url);
	if (request.method !== 'GET' || !inScope(url)) return;

	if (request.mode === 'navigate' && !url.pathname.startsWith(`${scope.pathname}api/`)) {
		event.respondWith(fetch(request).catch(offlineResponse));
	} else if (staticAssets.has(url.href)) {
		event.respondWith(
			caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request))
		);
	}
});

function inScope(url: URL) {
	return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
}

function notificationUrl(path: unknown) {
	if (typeof path !== 'string') return scope;
	try {
		const url = new URL(path, scope);
		return inScope(url) ? url : scope;
	} catch {
		return scope;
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
				icon: pushIcon,
				tag: 'solivra-invoices'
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
			if (matching) {
				await matching.focus();
				return;
			}
			const running = clients.find((client) => inScope(new URL(client.url)));
			if (running) {
				try {
					const navigated = await running.navigate(target.href);
					if (navigated) {
						await navigated.focus();
						return;
					}
				} catch {
					// Open a fresh window if the existing client cannot navigate.
				}
			}
			await worker.clients.openWindow(target.href);
		})
	);
});
