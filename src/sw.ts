/** Offline support: stores every file of the build and serves it from there. */
export type {}; // makes this file a module, so `self` can be typed

declare const self: ServiceWorkerGlobalScope & {
  __PRECACHE__: string[];
  __VERSION__: string;
};

const FILES = self.__PRECACHE__;
const CACHE = `nahw-${self.__VERSION__}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('nahw-') && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

// The page asks for this when the learner accepts an update.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit =
        request.mode === 'navigate'
          ? await cache.match('./')
          : // Each file has one version, so a host's `Vary` header must not hide it.
            await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      return hit ?? fetch(request);
    })(),
  );
});
