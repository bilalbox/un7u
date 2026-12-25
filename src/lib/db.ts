/**
 * A very small IndexedDB layer. If the browser refuses storage (some private
 * modes and embedded previews do), the app keeps working and progress lives in
 * memory until the page closes; `storageWorks` tells the settings screen.
 */

const STORES = ['questions', 'lessons'] as const;
export type Store = (typeof STORES)[number];

export let storageWorks = true;

const opened: Promise<IDBDatabase | null> = new Promise((resolve) => {
  const fail = () => {
    storageWorks = false;
    resolve(null);
  };
  try {
    const request = indexedDB.open('nahw', 1);
    request.onupgradeneeded = () => {
      for (const s of STORES) request.result.createObjectStore(s, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = fail;
    request.onblocked = fail;
  } catch {
    fail();
  }
});

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });

export async function readAll<T>(store: Store): Promise<T[]> {
  const db = await opened;
  if (!db) return [];
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  });
}

export async function write(store: Store, ...values: object[]): Promise<void> {
  const db = await opened;
  if (!db || !values.length) return;
  const tx = db.transaction(store, 'readwrite');
  // Plain copies: IndexedDB cannot store Svelte's reactive proxies.
  for (const v of values) tx.objectStore(store).put({ ...v });
  await done(tx);
}

export async function clearAll(): Promise<void> {
  const db = await opened;
  if (!db) return;
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) tx.objectStore(s).clear();
  await done(tx);
}
