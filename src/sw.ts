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
    (async () => {
      const cache = await caches.open(CACHE);
      const before = await Promise.all(
        (await caches.keys()).filter((key) => key.startsWith('nahw-') && key !== CACHE).map((key) => caches.open(key)),
      );
      /** Only names in `assets/` carry a hash of the content, so only there does the same name mean the same file. */
      const copied = async (url: string): Promise<boolean> => {
        if (!url.startsWith('assets/')) return false;
        for (const old of before) {
          const hit = await old.match(url, { ignoreVary: true });
          if (hit?.ok) {
            await cache.put(url, hit);
            return true;
          }
        }
        return false;
      };
      const here = await Promise.all(FILES.map(copied));
      await cache.addAll(FILES.filter((_, i) => !here[i]).map((url) => new Request(url, { cache: 'reload' })));
    })(),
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

// The page asks for this when the learner accepts an update. Pages of versions before pwakit send the
// bare string, and it is the newer worker that hears them.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING' || event.data === 'skip-waiting') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const scopePath = new URL(self.registration.scope).pathname;
  const isAppEntry =
    request.mode === 'navigate' &&
    (url.pathname === scopePath ||
      url.pathname === `${scopePath}index.html` ||
      (scopePath.endsWith('/') && url.pathname === scopePath.slice(0, -1)));

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = isAppEntry
        ? await cache.match('./')
        : // Each file has one version, so a host's `Vary` header must not hide it.
          await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      return hit ?? fetch(request);
    })(),
  );
});
