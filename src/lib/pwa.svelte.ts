/** Offline support: registers the service worker and reports its state. */

export const pwa = $state({
  /** The whole app is stored on the device. */
  offlineReady: false,
  /** A newer version is downloaded and waiting. */
  updateReady: false,
});

let waiting: ServiceWorker | null = null;

export async function startPwa(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });

    const follow = (worker: ServiceWorker | null) => {
      if (!worker) return;
      const check = () => {
        if (worker.state !== 'installed') return;
        if (navigator.serviceWorker.controller) {
          waiting = worker;
          pwa.updateReady = true;
        }
      };
      check();
      worker.addEventListener('statechange', check);
    };
    follow(registration.waiting);
    follow(registration.installing);
    registration.addEventListener('updatefound', () => follow(registration.installing));

    await navigator.serviceWorker.ready;
    pwa.offlineReady = true;
  } catch {
    // No service worker here (for example an embedded preview); the app still runs online.
  }
}

export function applyUpdate(): void {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  waiting?.postMessage('skip-waiting');
}
