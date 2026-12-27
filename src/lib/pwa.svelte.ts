/** Offline support: registers the service worker and reports its state. */

export const pwa = $state({
  /** The whole app is stored on the device. */
  offlineReady: false,
  /** A newer version is downloaded and waiting. */
  updateReady: false,
});

let waiting: ServiceWorker | null = null;
let activeContainer: ServiceWorkerContainer | null = null;
let reloadOnce: (() => void) | null = null;
let hasControllerListener = false;

export async function attachPwa(container: ServiceWorkerContainer, reload: () => void): Promise<void> {
  waiting = null;
  pwa.offlineReady = false;
  pwa.updateReady = false;
  activeContainer = container;

  let reloading = false;
  reloadOnce = () => {
    if (reloading) return;
    reloading = true;
    reload();
  };

  const hadController = Boolean(container.controller);
  hasControllerListener = hadController;
  if (hadController) {
    container.addEventListener('controllerchange', reloadOnce, { once: true });
  }

  try {
    const registration = await container.register('./sw.js', { updateViaCache: 'none' });

    const follow = (worker: ServiceWorker | null) => {
      if (!worker) return;
      const check = () => {
        if (worker.state === 'installed') {
          if (container.controller) {
            waiting = worker;
            pwa.updateReady = true;
          }
          return;
        }
        if ((worker.state === 'activated' || worker.state === 'redundant') && waiting === worker) {
          waiting = null;
          pwa.updateReady = false;
        }
      };
      check();
      worker.addEventListener('statechange', check);
    };
    follow(registration.waiting);
    follow(registration.installing);
    registration.addEventListener('updatefound', () => follow(registration.installing));

    await container.ready;
    pwa.offlineReady = true;
  } catch {
    // No service worker here (for example an embedded preview); the app still runs online.
  }
}

export async function startPwa(): Promise<void> {
  if (
    !import.meta.env.PROD ||
    import.meta.env.MODE === 'single' ||
    !('serviceWorker' in navigator) ||
    !location.protocol.startsWith('http')
  ) {
    return;
  }
  await attachPwa(navigator.serviceWorker, () => location.reload());
}

export function applyUpdate(): void {
  if (!waiting) return;
  if (activeContainer && !hasControllerListener && reloadOnce) {
    hasControllerListener = true;
    activeContainer.addEventListener('controllerchange', reloadOnce, { once: true });
  }
  waiting.postMessage('skip-waiting');
}
