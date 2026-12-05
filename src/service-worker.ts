/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />

import { build, files, version } from '$service-worker';

const worker = self as unknown as ServiceWorkerGlobalScope;

// One cache per build; old caches are removed on activate.
const CACHE = `splitkita-${version}`;
const NAV_CACHE = `splitkita-pages-${version}`;
const OFFLINE_URL = '/offline.html';

// Hashed assets + static files are safe to precache.
const PRECACHE = [...new Set([...build, ...files])];

worker.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			await cache.addAll(PRECACHE);
			await worker.skipWaiting();
		})()
	);
});

worker.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key !== CACHE && key !== NAV_CACHE) {
					await caches.delete(key);
				}
			}
			await worker.clients.claim();
		})()
	);
});

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== worker.location.origin) return;

	// API calls and runtime config must always hit the network.
	if (url.pathname.startsWith('/api/')) return;
	if (url.pathname === '/_app/env.js') return;

	if (request.mode === 'navigate') {
		event.respondWith(networkFirst(request));
		return;
	}

	if (isStaticAsset(url.pathname)) {
		event.respondWith(cacheFirst(request));
	}
});

function isStaticAsset(pathname: string): boolean {
	return (
		pathname.startsWith('/_app/immutable/') ||
		pathname.startsWith('/icons/') ||
		pathname === '/favicon.svg' ||
		pathname === '/manifest.webmanifest'
	);
}

async function networkFirst(request: Request): Promise<Response> {
	try {
		const response = await fetch(request);
		if (response.ok) {
			const cache = await caches.open(NAV_CACHE);
			await cache.put(request, response.clone());
		}
		return response;
	} catch {
		const cached = await (await caches.open(NAV_CACHE)).match(request);
		if (cached) return cached;
		const offline = await (await caches.open(CACHE)).match(OFFLINE_URL);
		return offline ?? Response.error();
	}
}

async function cacheFirst(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE);
	const cached = await cache.match(request);
	if (cached) return cached;

	const response = await fetch(request);
	if (response.ok) {
		await cache.put(request, response.clone());
	}
	return response;
}
