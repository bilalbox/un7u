/** Offline support: registers the service worker and reports its state. */
import { AppUpdates, type UpdateEnvironment, type UpdateStatus } from '../pwakit/update';

export const pwa = $state({
  /** The whole app is stored on the device. */
  offlineReady: false,
  /** Whether a newer version is there, or is being looked for. */
  update: 'unavailable' as UpdateStatus,
});

let updates = new AppUpdates();

/** `env` is for tests: without it the browser's own page, connection and reload are used. */
export async function attachPwa(container: ServiceWorkerContainer, env?: UpdateEnvironment): Promise<void> {
  pwa.offlineReady = false;
  updates = new AppUpdates();
  updates.subscribe((status) => {
    pwa.update = status;
  });
  try {
    updates.watch(await container.register('./sw.js', { updateViaCache: 'none' }), env);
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
  await attachPwa(navigator.serviceWorker);
}

export const applyUpdate = (): void => updates.apply();
export const checkForUpdate = (): Promise<void> => updates.check();
