// Offline support for Wishasaz.
// Bump CACHE_VERSION whenever the list of core files changes.
const CACHE_VERSION = 'wishasaz-v4';

const CORE_FILES = [
	'./',
	'index.html',
	'style.css',
	'script/app.js',
	'manifest.json',
	'fonts/ir_b.woff',
	'img/logo.webp',
	'img/logo-static.webp',
	'img/logo-share.webp',
	'img/tit.png',
	'img/1.png',
	'img/2.png',
	'img/3.png',
	'img/icons/icon-192.png',
	'img/icons/icon-512.png',
	'img/icons/apple-touch-icon.png',
	'dic/1.txt',
	'dic/2.txt',
	'dic/3.txt',
	'dic/4.txt',
	'dic/5.txt',
	'dic/dictionary.txt',
];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE_VERSION)
			.then((cache) => cache.addAll(CORE_FILES))
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

// Network first, so players always get the latest version when online;
// fall back to the cache when offline. Audio is left to the browser
// because it is fetched with range requests, which cannot be cached.
self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== self.location.origin) return;
	if (request.destination === 'audio' || request.headers.has('range')) return;

	event.respondWith(
		fetch(request)
			.then((response) => {
				if (response.ok && response.status === 200) {
					const copy = response.clone();
					caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
				}
				return response;
			})
			.catch(() => caches.match(request, { ignoreSearch: true })
				.then((cached) => cached || (request.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
	);
});
