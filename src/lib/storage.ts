/**
 * Storage seam shared by Learner Progress and Display Context.
 *
 * Per ADR-0001, the Browser Adapter keeps `questions` and `lessons` in IndexedDB
 * `nahw` v1 and `words`, `hints`, and `settings` in `localStorage` with zero
 * schema bump, hiding the split behind one uniform async seam.
 */

export interface QuestionRecord {
  readonly key: string;
  /** 0 = missed last time; each success on a due day moves it up one. */
  readonly box: number;
  /** Next due timestamp (ms since epoch). */
  readonly due: number;
  readonly seen: number;
  readonly right: number;
}

export interface LessonRecord {
  readonly key: string;
  /** Best share of first-try right answers, 0 to 1. */
  readonly best: number;
  /** Step index to resume the Lesson from. */
  readonly step: number;
  readonly updated: number;
}

export type WordState = 'known' | 'missed';

export interface StorageBuckets {
  questions: readonly QuestionRecord[];
  lessons: readonly LessonRecord[];
  words: Readonly<Record<string, WordState>>;
  hints: readonly string[];
  settings: unknown;
}

export type StorageBucket = keyof StorageBuckets;

export type StorageChange =
  | { readonly put: { readonly questions?: readonly QuestionRecord[]; readonly lessons?: readonly LessonRecord[] } }
  | { readonly replace: Partial<StorageBuckets> }
  /** Adds to what is saved, so that another open tab loses nothing. */
  | { readonly merge: { readonly words?: Readonly<Record<string, WordState>>; readonly hints?: readonly string[] } };

export interface Storage {
  /** False once browser persistence fails to open or rejects a write; session continues in memory. */
  readonly durable: boolean;
  onDurabilityChange(listener: (durable: boolean) => void): () => void;
  read<K extends StorageBucket>(buckets: readonly K[]): Promise<Pick<StorageBuckets, K>>;
  write(change: StorageChange): Promise<void>;
  requestPersistence(): void;
}

// ---------------------------------------------------------------- cloning

const cloneQuestions = (list: readonly QuestionRecord[]): QuestionRecord[] => list.map((r) => ({ ...r }));
const cloneLessons = (list: readonly LessonRecord[]): LessonRecord[] => list.map((r) => ({ ...r }));
const cloneWords = (words: Readonly<Record<string, WordState>>): Record<string, WordState> => ({ ...words });
const cloneHints = (hints: readonly string[]): string[] => [...hints];
const cloneSettings = (v: unknown): unknown => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// ---------------------------------------------------------------- Browser Adapter (ADR-0001)

const IDB_STORES = ['questions', 'lessons'] as const;
const LS_KEYS = {
  words: 'nahw-words',
  hints: 'nahw-hints',
  settings: 'nahw-settings',
} as const;

const txDone = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () =>
      reject(tx.error ?? new DOMException('IndexedDB transaction aborted', 'AbortError'));
  });

/** What a browser throws once it has dropped the connection, as Safari does in the background. */
const LOST: ReadonlySet<string> = new Set(['InvalidStateError', 'UnknownError', 'AbortError']);

const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function getLocalStorage(): { ok: boolean; storage: globalThis.Storage | undefined } {
  try {
    const storage = globalThis.localStorage;
    return storage ? { ok: true, storage } : { ok: false, storage: undefined };
  } catch {
    return { ok: false, storage: undefined };
  }
}

function readLocalJson(key: string): { ok: boolean; value: unknown } {
  const { ok, storage } = getLocalStorage();
  if (!ok || !storage) return { ok: false, value: undefined };
  try {
    const raw = storage.getItem(key);
    if (raw === null || raw === undefined) return { ok: true, value: undefined };
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch (err) {
    // SyntaxError = corrupt JSON (storage still works); SecurityError/other = blocked storage.
    if (err instanceof SyntaxError) return { ok: true, value: undefined };
    return { ok: false, value: undefined };
  }
}

function parseWords(value: unknown): Record<string, WordState> {
  const words: Record<string, WordState> = {};
  if (isPlainRecord(value)) {
    for (const [id, st] of Object.entries(value)) {
      if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
      if (st === 'known' || st === 'missed') words[id] = st;
    }
  }
  return words;
}

const parseHints = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

export function createBrowserStorage(): Storage {
  let durable = true;
  const listeners = new Set<(d: boolean) => void>();
  let dbPromise: Promise<IDBDatabase | null> | null = null;
  /** The connection that `dbPromise` gave, until it is forgotten. */
  let openedDb: IDBDatabase | null = null;

  function markUnavailable() {
    if (!durable) return;
    durable = false;
    for (const fn of listeners) fn(false);
  }

  function openDb(): Promise<IDBDatabase | null> {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      const fail = () => {
        markUnavailable();
        resolve(null);
      };
      try {
        if (typeof indexedDB === 'undefined') return fail();
        const request = indexedDB.open('nahw', 1);
        request.onupgradeneeded = () => {
          for (const store of IDB_STORES) request.result.createObjectStore(store, { keyPath: 'key' });
        };
        request.onsuccess = () => {
          const db = request.result;
          openedDb = db;
          db.onclose = () => forget(db);
          resolve(db);
        };
        request.onerror = fail;
        request.onblocked = fail;
      } catch {
        fail();
      }
    });
    return dbPromise;
  }

  /** Drops a dead connection, so that the next use opens another. */
  function forget(db: IDBDatabase) {
    if (openedDb === db) {
      openedDb = null;
      dbPromise = null;
    }
    try {
      db.close();
    } catch {
      // It is already gone.
    }
  }

  /** Runs `use`; if the connection was lost, opens another and runs it once more. */
  async function withDb<T>(use: (db: IDBDatabase) => Promise<T>): Promise<T | undefined> {
    const db = await openDb();
    if (!db) return undefined;
    try {
      return await use(db);
    } catch (err) {
      if (!LOST.has((err as { name?: string } | null)?.name ?? '')) throw err;
      forget(db);
      const again = await openDb();
      if (!again) throw err;
      return use(again);
    }
  }

  async function readIdbStore<T>(db: IDBDatabase, store: (typeof IDB_STORES)[number]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const req = db.transaction(store).objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
  }

  /** Reads and writes in one synchronous stretch, so that no other tab's save falls between. */
  function mergeLocal(key: string, add: (saved: unknown) => unknown) {
    const { ok, value } = readLocalJson(key);
    if (!ok) return markUnavailable();
    try {
      getLocalStorage().storage?.setItem(key, JSON.stringify(add(value)));
    } catch {
      markUnavailable();
    }
  }

  return {
    get durable() {
      return durable;
    },
    onDurabilityChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async read<K extends StorageBucket>(buckets: readonly K[]): Promise<Pick<StorageBuckets, K>> {
      const out: Partial<StorageBuckets> = {};
      for (const b of buckets) {
        if (b === 'questions') {
          try {
            const found = await withDb((db) => readIdbStore<QuestionRecord>(db, 'questions'));
            out.questions = cloneQuestions(found ?? []);
          } catch {
            markUnavailable();
            out.questions = [];
          }
        } else if (b === 'lessons') {
          try {
            const found = await withDb((db) => readIdbStore<LessonRecord>(db, 'lessons'));
            out.lessons = cloneLessons(found ?? []);
          } catch {
            markUnavailable();
            out.lessons = [];
          }
        } else if (b === 'words') {
          const { ok, value } = readLocalJson(LS_KEYS.words);
          if (!ok) markUnavailable();
          out.words = parseWords(value);
        } else if (b === 'hints') {
          const { ok, value } = readLocalJson(LS_KEYS.hints);
          if (!ok) markUnavailable();
          out.hints = parseHints(value);
        } else if (b === 'settings') {
          const { ok, value } = readLocalJson(LS_KEYS.settings);
          if (!ok) markUnavailable();
          out.settings = value;
        }
      }
      return out as Pick<StorageBuckets, K>;
    },

    async write(change: StorageChange): Promise<void> {
      if ('put' in change) {
        const { questions, lessons } = change.put;
        const stores: ('questions' | 'lessons')[] = [];
        if (questions?.length) stores.push('questions');
        if (lessons?.length) stores.push('lessons');
        if (!stores.length) return;
        try {
          await withDb(async (db) => {
            const tx = db.transaction(stores, 'readwrite');
            if (questions?.length) for (const r of questions) tx.objectStore('questions').put({ ...r });
            if (lessons?.length) for (const r of lessons) tx.objectStore('lessons').put({ ...r });
            await txDone(tx);
          });
        } catch (err) {
          markUnavailable();
          throw err;
        }
        return;
      }

      if ('merge' in change) {
        const { words, hints } = change.merge;
        if (words) mergeLocal(LS_KEYS.words, (saved) => ({ ...parseWords(saved), ...words }));
        if (hints) mergeLocal(LS_KEYS.hints, (saved) => [...new Set([...parseHints(saved), ...hints])]);
        return;
      }

      const rep = change.replace;
      const lsTargets: (keyof typeof LS_KEYS)[] = [];
      if ('words' in rep) lsTargets.push('words');
      if ('hints' in rep) lsTargets.push('hints');
      if ('settings' in rep) lsTargets.push('settings');

      const idbTargets: ('questions' | 'lessons')[] = [];
      if ('questions' in rep) idbTargets.push('questions');
      if ('lessons' in rep) idbTargets.push('lessons');

      // Open IndexedDB before touching localStorage so an unavailable IDB never leaves split-brain state.
      if (idbTargets.length && !(await openDb())) {
        if (lsTargets.length) throw new Error('IndexedDB unavailable');
        return;
      }

      // Capture previous localStorage values so a failed cross-substrate replace can roll back.
      const prevLs = new Map<string, string | null>();
      const restoreLs = () => {
        const { ok, storage } = getLocalStorage();
        if (!ok || !storage) {
          markUnavailable();
          return;
        }
        for (const [k, v] of prevLs) {
          try {
            if (v === null) storage.removeItem(k);
            else storage.setItem(k, v);
          } catch {
            markUnavailable();
          }
        }
      };

      if (lsTargets.length) {
        const { ok, storage } = getLocalStorage();
        if (!ok || !storage) {
          markUnavailable();
          if (idbTargets.length === 0) return;
          throw new Error('localStorage unavailable');
        }
        try {
          for (const bucket of lsTargets) {
            const lsKey = LS_KEYS[bucket];
            prevLs.set(lsKey, storage.getItem(lsKey));
          }
          for (const bucket of lsTargets) {
            const lsKey = LS_KEYS[bucket];
            const val = rep[bucket];
            if (val === undefined) storage.removeItem(lsKey);
            else storage.setItem(lsKey, JSON.stringify(val));
          }
        } catch (err) {
          restoreLs();
          if (idbTargets.length === 0) {
            // Single-bucket localStorage write (e.g. settings/words/hints): degrade gracefully.
            markUnavailable();
            return;
          }
          throw err;
        }
      }

      if (idbTargets.length) {
        try {
          const done = await withDb(async (db) => {
            const tx = db.transaction(idbTargets, 'readwrite');
            if ('questions' in rep) {
              const store = tx.objectStore('questions');
              store.clear();
              for (const r of rep.questions ?? []) store.put({ ...r });
            }
            if ('lessons' in rep) {
              const store = tx.objectStore('lessons');
              store.clear();
              for (const r of rep.lessons ?? []) store.put({ ...r });
            }
            await txDone(tx);
            return true;
          });
          // The connection closed after the check above, and no other could be opened.
          if (!done) throw new Error('IndexedDB unavailable');
        } catch (err) {
          restoreLs();
          throw err;
        }
      }
    },

    requestPersistence() {
      void globalThis.navigator?.storage?.persist?.().catch(() => {});
    },
  };
}

// ---------------------------------------------------------------- In-Memory Adapter (tests)

export interface MemoryStorageSeed {
  readonly questions?: readonly QuestionRecord[];
  readonly lessons?: readonly LessonRecord[];
  readonly words?: Readonly<Record<string, WordState>>;
  readonly hints?: readonly string[];
  readonly settings?: unknown;
  readonly durable?: boolean;
}

export interface MemoryStorage extends Storage {
  /** Direct cloned snapshot of all 5 persisted buckets for assertions. */
  peek(): StorageBuckets;
  /** Causes the next matching operation to reject (simulating quota or IO errors). */
  failNext(op: 'read' | 'put' | 'replace', error?: Error): void;
  setDurable(durable: boolean): void;
}

export function createMemoryStorage(seed: MemoryStorageSeed = {}): MemoryStorage {
  let questions = new Map((seed.questions ?? []).map((r) => [r.key, { ...r }]));
  let lessons = new Map((seed.lessons ?? []).map((r) => [r.key, { ...r }]));
  let words: Record<string, WordState> = cloneWords(seed.words ?? {});
  let hints: string[] = cloneHints(seed.hints ?? []);
  let settings: unknown = cloneSettings(seed.settings);
  let durable = seed.durable ?? true;
  const listeners = new Set<(d: boolean) => void>();
  const failures = new Map<'read' | 'put' | 'replace', Error>();

  function setDurable(next: boolean) {
    if (durable === next) return;
    durable = next;
    for (const fn of listeners) fn(next);
  }

  return {
    get durable() {
      return durable;
    },
    onDurabilityChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async read<K extends StorageBucket>(buckets: readonly K[]): Promise<Pick<StorageBuckets, K>> {
      const err = failures.get('read');
      if (err) {
        failures.delete('read');
        setDurable(false);
        throw err;
      }
      const out: Partial<StorageBuckets> = {};
      for (const b of buckets) {
        if (b === 'questions') out.questions = cloneQuestions([...questions.values()]);
        else if (b === 'lessons') out.lessons = cloneLessons([...lessons.values()]);
        else if (b === 'words') out.words = cloneWords(words);
        else if (b === 'hints') out.hints = cloneHints(hints);
        else if (b === 'settings') out.settings = cloneSettings(settings);
      }
      return out as Pick<StorageBuckets, K>;
    },
    async write(change: StorageChange): Promise<void> {
      const kind = 'put' in change ? 'put' : 'replace';
      const err = failures.get(kind);
      if (err) {
        failures.delete(kind);
        if (kind === 'put') setDurable(false);
        throw err;
      }
      if ('put' in change) {
        if (!durable) return;
        for (const r of change.put.questions ?? []) questions.set(r.key, { ...r });
        for (const r of change.put.lessons ?? []) lessons.set(r.key, { ...r });
        return;
      }
      if (!durable) return;
      if ('merge' in change) {
        words = { ...words, ...change.merge.words };
        hints = [...new Set([...hints, ...(change.merge.hints ?? [])])];
        return;
      }
      const rep = change.replace;
      if ('questions' in rep) questions = new Map((rep.questions ?? []).map((r) => [r.key, { ...r }]));
      if ('lessons' in rep) lessons = new Map((rep.lessons ?? []).map((r) => [r.key, { ...r }]));
      if ('words' in rep) words = cloneWords(rep.words ?? {});
      if ('hints' in rep) hints = cloneHints(rep.hints ?? []);
      if ('settings' in rep) settings = cloneSettings(rep.settings);
    },
    requestPersistence() {},
    peek(): StorageBuckets {
      return {
        questions: cloneQuestions([...questions.values()]),
        lessons: cloneLessons([...lessons.values()]),
        words: cloneWords(words),
        hints: cloneHints(hints),
        settings: cloneSettings(settings),
      };
    },
    failNext(op, error = new Error(`Simulated ${op} failure`)) {
      failures.set(op, error);
    },
    setDurable,
  };
}
