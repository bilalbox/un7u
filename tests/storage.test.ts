import { afterEach, describe, expect, it, vi } from 'vitest';
import { appCurriculum } from '../src/lib/curriculum';
import { createClock, openLearnerProgress } from '../src/lib/progress';
import { createBrowserStorage, createMemoryStorage, type StorageChange } from '../src/lib/storage';

describe('Storage seam & Learner Progress durability', () => {
  it('hydrates and persists across sessions through the In-Memory Adapter', async () => {
    const storage = createMemoryStorage();
    const clock = createClock(new Date(2026, 0, 1, 10));
    const s1 = await openLearnerProgress({ storage, curriculum: appCurriculum, clock: clock.now });

    s1.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    s1.record({ type: 'quiz', lessonId: 'fil-fail', share: 0.9 });
    s1.record({ type: 'word', wordId: 'talib', correct: true });
    s1.record({ type: 'hint', hint: 'help-exists' });
    await s1.flush();

    // New LearnerProgress instance hydrating from the same Storage adapter sees everything.
    const s2 = await openLearnerProgress({ storage, curriculum: appCurriculum, clock: clock.now });
    expect(s2.question('fil-fail/q3')).toMatchObject({ box: 1, fade: 1, rank: 2 });
    expect(s2.snapshot().lessons.get('fil-fail')?.best).toBe(0.9);
    expect(s2.snapshot().words.get('talib')).toBe('known');
    expect(s2.snapshot().hints.has('help-exists')).toBe(true);
  });

  it('clears all 4 Learner Progress buckets on reset without touching Display Context settings', async () => {
    const storage = createMemoryStorage({
      settings: { version: 2, locale: 'ar', localeChosen: true, help: 'id' },
    });
    const progress = await openLearnerProgress({ storage, curriculum: appCurriculum });
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    progress.record({ type: 'quiz', lessonId: 'fil-fail', share: 1 });
    progress.record({ type: 'word', wordId: 'talib', correct: true });
    progress.record({ type: 'hint', hint: 'choice' });
    await progress.flush();

    await progress.reset();
    expect(progress.snapshot().words.size).toBe(0);
    expect(progress.snapshot().hints.size).toBe(0);
    expect(progress.snapshot().lessons.get('fil-fail')?.status).toBe('new');
    expect(storage.peek().questions).toEqual([]);
    expect(storage.peek().lessons).toEqual([]);
    expect(storage.peek().words).toEqual({});
    expect(storage.peek().hints).toEqual([]);
    expect(storage.peek().settings).toMatchObject({ help: 'id' });
  });

  it('leaves memory and storage untouched if backup import fails at the storage seam', async () => {
    const storage = createMemoryStorage({
      lessons: [{ key: 'fil-fail', best: 0.9, step: 0, updated: 1 }],
      words: { talib: 'known' },
      hints: ['choice'],
    });
    const errors: unknown[] = [];
    const progress = await openLearnerProgress({
      storage,
      curriculum: appCurriculum,
      onWriteError: (e) => errors.push(e),
    });

    storage.failNext('replace', new Error('QuotaExceededError'));
    const ok = await progress.importBackup(
      JSON.stringify({ app: 'nahw', version: 1, questions: [], lessons: [], words: {}, hints: [] }),
    );

    expect(ok).toBe(false);
    expect(errors).toHaveLength(1);
    expect(progress.snapshot().lessons.get('fil-fail')?.best).toBe(0.9);
    expect(progress.snapshot().words.get('talib')).toBe('known');
    expect(progress.snapshot().hints.has('choice')).toBe(true);
    expect(storage.peek().words).toEqual({ talib: 'known' });
    expect(progress.durable).toBe(true);
  });

  it('degrades gracefully to memory-only on incremental write failure without dropping session answers', async () => {
    const storage = createMemoryStorage();
    const errors: unknown[] = [];
    const progress = await openLearnerProgress({
      storage,
      curriculum: appCurriculum,
      onWriteError: (e) => errors.push(e),
    });

    storage.failNext('put', new Error('QuotaExceededError'));
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    await progress.flush();

    expect(progress.durable).toBe(false);
    expect(errors).toHaveLength(1);
    expect(progress.question('fil-fail/q3').box).toBe(1);
  });
});

// ---------------------------------------------------------------- Fake Browser Substrates

interface FakeLocalStorageOptions {
  seed?: Record<string, string>;
  throwOnGet?: Error | ((key: string) => Error | undefined);
  throwOnSet?: Error | ((key: string, value: string) => Error | undefined);
}

function createFakeLocalStorage(options: FakeLocalStorageOptions = {}) {
  const data = new Map<string, string>(Object.entries(options.seed ?? {}));

  const api: globalThis.Storage & { dump: () => Record<string, string> } = {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    getItem(key: string) {
      if (options.throwOnGet instanceof Error) throw options.throwOnGet;
      const err = options.throwOnGet?.(key);
      if (err) throw err;
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.throwOnSet instanceof Error) throw options.throwOnSet;
      const err = options.throwOnSet?.(key, value);
      if (err) throw err;
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
    dump() {
      return Object.fromEntries(data);
    },
  };
  return api;
}

interface FakeIndexedDBOptions {
  openMode?: 'ok' | 'error' | 'blocked';
  seed?: Record<string, readonly Record<string, unknown>[]>;
}

function createFakeIndexedDB(options: FakeIndexedDBOptions = {}) {
  const stores = new Map<string, Map<string, Record<string, unknown>>>();
  for (const [storeName, records] of Object.entries(options.seed ?? {})) {
    const map = new Map<string, Record<string, unknown>>();
    for (const r of records) map.set(String(r.key), { ...r });
    stores.set(storeName, map);
  }

  let upgraded = stores.size > 0;
  let nextWriteError: Error | null = null;
  let openedName: string | null = null;
  let openedVersion: number | null = null;
  let openMode = options.openMode;
  let opens = 0;
  const connections: { lost: boolean }[] = [];

  const connect = () => ({
    lost: false,
    onclose: null as (() => void) | null,
    close() {},
    createObjectStore(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      return {} as IDBObjectStore;
    },
    transaction(storeNames: string | string[], mode: IDBTransactionMode = 'readonly') {
      if (this.lost) throw new DOMException('The database connection is closing', 'InvalidStateError');
      const names = typeof storeNames === 'string' ? [storeNames] : storeNames;
      const staged = new Map<string, Map<string, Record<string, unknown>>>();
      for (const name of names) {
        const live = stores.get(name) ?? new Map<string, Record<string, unknown>>();
        staged.set(name, new Map([...live.entries()].map(([k, v]) => [k, { ...v }])));
      }

      const tx: {
        error: Error | null;
        oncomplete: (() => void) | null;
        onerror: (() => void) | null;
        onabort: (() => void) | null;
        objectStore: (name: string) => {
          getAll: () => unknown;
          put: (value: Record<string, unknown>) => void;
          clear: () => void;
        };
      } = {
        error: null,
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore(name: string) {
          const target = staged.get(name) ?? new Map<string, Record<string, unknown>>();
          return {
            getAll() {
              const req: {
                result: unknown;
                error: Error | null;
                onsuccess: (() => void) | null;
                onerror: (() => void) | null;
              } = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
              };
              queueMicrotask(() => {
                const live = stores.get(name);
                req.result = live ? [...live.values()].map((v) => ({ ...v })) : [];
                req.onsuccess?.();
              });
              return req;
            },
            put(value: Record<string, unknown>) {
              target.set(String(value.key), { ...value });
            },
            clear() {
              target.clear();
            },
          };
        },
      };

      if (mode === 'readwrite') {
        queueMicrotask(() => {
          if (nextWriteError) {
            const err = nextWriteError;
            nextWriteError = null;
            tx.error = err;
            tx.onerror?.();
            return;
          }
          for (const [name, map] of staged) stores.set(name, map);
          tx.oncomplete?.();
        });
      }

      return tx as unknown as IDBTransaction;
    },
  });

  const factory = {
    open(name: string, version = 1) {
      openedName = name;
      openedVersion = version;
      opens++;
      const db = connect();
      connections.push(db);
      const req: {
        result: unknown;
        error: Error | null;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
        onblocked: (() => void) | null;
      } = {
        result: db,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      queueMicrotask(() => {
        if (openMode === 'blocked') {
          req.onblocked?.();
          return;
        }
        if (openMode === 'error') {
          req.error = new Error('IndexedDB open failed');
          req.onerror?.();
          return;
        }
        if (!upgraded) {
          upgraded = true;
          req.onupgradeneeded?.();
        }
        req.onsuccess?.();
      });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return {
    factory,
    /** The connections already open stop working; later ones are sound. */
    loseConnection() {
      for (const db of connections) db.lost = true;
    },
    refuseOpens() {
      openMode = 'error';
    },
    get opens() {
      return opens;
    },
    failNextWrite(err: Error = new Error('QuotaExceededError')) {
      nextWriteError = err;
    },
    dumpStore(name: string): Record<string, unknown>[] {
      return [...(stores.get(name)?.values() ?? [])].map((v) => ({ ...v }));
    },
    get opened() {
      return { name: openedName, version: openedVersion };
    },
  };
}

describe('Browser Adapter (createBrowserStorage)', () => {
  const prevLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  afterEach(() => {
    if (prevLocalStorageDesc) {
      Object.defineProperty(globalThis, 'localStorage', prevLocalStorageDesc);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
    vi.unstubAllGlobals();
  });

  it('persists and reads back all 5 buckets across ADR-0001 substrates', async () => {
    const ls = createFakeLocalStorage();
    const idb = createFakeIndexedDB();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', idb.factory);

    const s1 = createBrowserStorage();
    const questions = [{ key: 'fil-fail/q1', box: 2, due: 1000, seen: 2, right: 2 }];
    const lessons = [{ key: 'fil-fail', best: 0.9, step: 3, updated: 500 }];
    const words = { talib: 'known' as const };
    const hints = ['choice', 'help-exists'];
    const settings = { version: 2, locale: 'ar', localeChosen: true };

    await s1.write({ put: { questions, lessons } });
    await s1.write({ replace: { words, hints, settings } });

    expect(idb.opened).toEqual({ name: 'nahw', version: 1 });
    expect(idb.dumpStore('questions')).toEqual(questions);
    expect(idb.dumpStore('lessons')).toEqual(lessons);
    expect(ls.dump()).toEqual({
      'nahw-words': JSON.stringify(words),
      'nahw-hints': JSON.stringify(hints),
      'nahw-settings': JSON.stringify(settings),
    });
    expect(s1.durable).toBe(true);

    const s2 = createBrowserStorage();
    const readBack = await s2.read(['questions', 'lessons', 'words', 'hints', 'settings']);
    expect(readBack).toEqual({ questions, lessons, words, hints, settings });
    expect(s2.durable).toBe(true);
  });

  it('treats corrupt JSON in localStorage as empty without dropping durability', async () => {
    const ls = createFakeLocalStorage({
      seed: {
        'nahw-words': '{bad',
        'nahw-settings': '{bad',
      },
    });
    const idb = createFakeIndexedDB();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', idb.factory);

    const storage = createBrowserStorage();
    const readBack = await storage.read(['words', 'hints', 'settings']);

    expect(readBack).toEqual({ words: {}, hints: [], settings: undefined });
    expect(storage.durable).toBe(true);
  });

  it('marks durable false and notifies listeners on localStorage SecurityError', async () => {
    const blockedGet = createFakeLocalStorage({
      throwOnGet: new DOMException('Blocked', 'SecurityError'),
    });
    vi.stubGlobal('localStorage', blockedGet);
    vi.stubGlobal('indexedDB', createFakeIndexedDB().factory);

    const s1 = createBrowserStorage();
    const changes: boolean[] = [];
    s1.onDurabilityChange((d) => changes.push(d));

    const res = await s1.read(['words']);
    expect(res.words).toEqual({});
    expect(s1.durable).toBe(false);
    expect(changes).toEqual([false]);

    const blockedSet = createFakeLocalStorage({
      throwOnSet: new DOMException('Blocked', 'SecurityError'),
    });
    vi.stubGlobal('localStorage', blockedSet);

    const s2 = createBrowserStorage();
    await expect(s2.write({ replace: { settings: { locale: 'en' } } })).resolves.toBeUndefined();
    expect(s2.durable).toBe(false);
  });

  it('returns empty arrays and marks durable false when IndexedDB is blocked or missing', async () => {
    vi.stubGlobal('localStorage', createFakeLocalStorage());
    vi.stubGlobal('indexedDB', createFakeIndexedDB({ openMode: 'blocked' }).factory);

    const blockedStorage = createBrowserStorage();
    const blockedRead = await blockedStorage.read(['questions', 'lessons']);
    expect(blockedRead).toEqual({ questions: [], lessons: [] });
    expect(blockedStorage.durable).toBe(false);

    vi.stubGlobal('indexedDB', undefined);

    const missingStorage = createBrowserStorage();
    const missingRead = await missingStorage.read(['questions', 'lessons']);
    expect(missingRead).toEqual({ questions: [], lessons: [] });
    expect(missingStorage.durable).toBe(false);
  });

  it('rolls back localStorage changes during cross-substrate replace when IndexedDB aborts', async () => {
    const seedQuestions = [{ key: 'fil-fail/q1', box: 1, due: 100, seen: 1, right: 1 }];
    const seedLessons = [{ key: 'fil-fail', best: 0.9, step: 0, updated: 42 }];
    const seedWords = JSON.stringify({ talib: 'known' });
    const seedHints = JSON.stringify(['choice']);

    const ls = createFakeLocalStorage({
      seed: {
        'nahw-words': seedWords,
        'nahw-hints': seedHints,
      },
    });
    const idb = createFakeIndexedDB({
      seed: {
        questions: seedQuestions,
        lessons: seedLessons,
      },
    });
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', idb.factory);

    const storage = createBrowserStorage();
    idb.failNextWrite(new Error('QuotaExceededError'));

    await expect(
      storage.write({ replace: { questions: [], lessons: [], words: {}, hints: [] } }),
    ).rejects.toThrow('QuotaExceededError');

    expect(ls.dump()).toEqual({
      'nahw-words': seedWords,
      'nahw-hints': seedHints,
    });
    expect(idb.dumpStore('questions')).toEqual(seedQuestions);
    expect(idb.dumpStore('lessons')).toEqual(seedLessons);
  });

  it('degrades gracefully when accessing globalThis.localStorage throws SecurityError', async () => {
    vi.stubGlobal('indexedDB', createFakeIndexedDB().factory);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });

    const storage = createBrowserStorage();
    await expect(storage.write({ replace: { settings: { version: 2 } } })).resolves.toBeUndefined();
    expect(storage.durable).toBe(false);
  });

  it('rejects multi-substrate replace without touching localStorage when IndexedDB is unavailable', async () => {
    const ls = createFakeLocalStorage({ seed: { 'nahw-words': '{"talib":"known"}' } });
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', undefined);

    const storage = createBrowserStorage();
    await expect(
      storage.write({ replace: { questions: [], lessons: [], words: { bab: 'known' }, hints: [] } }),
    ).rejects.toThrow('IndexedDB unavailable');

    expect(ls.dump()['nahw-words']).toBe('{"talib":"known"}');
    expect(storage.durable).toBe(false);
  });
});

describe('Browser Adapter after the connection is lost', () => {
  const lesson = { key: 'fil-fail', best: 0.9, step: 0, updated: 1 };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function open() {
    const ls = createFakeLocalStorage();
    const idb = createFakeIndexedDB();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', idb.factory);
    const storage = createBrowserStorage();
    const errors: unknown[] = [];
    const progress = await openLearnerProgress({
      storage,
      curriculum: appCurriculum,
      onWriteError: (e) => errors.push(e),
    });
    return { ls, idb, storage, progress, errors };
  }

  it('opens another and stores the answer', async () => {
    const { idb, storage, progress, errors } = await open();

    idb.loseConnection();
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    await progress.flush();

    expect(idb.dumpStore('questions')).toMatchObject([{ key: 'fil-fail/q3', seen: 1 }]);
    expect(storage.durable).toBe(true);
    expect(errors).toEqual([]);
  });

  it('opens another and replaces progress in both places', async () => {
    const { ls, idb, storage } = await open();

    idb.loseConnection();
    await storage.write({ replace: { lessons: [lesson], words: { talib: 'known' } } });

    expect(idb.dumpStore('lessons')).toEqual([lesson]);
    expect(ls.dump()['nahw-words']).toBe('{"talib":"known"}');
    expect(storage.durable).toBe(true);
  });

  it('gives up and reports the error when reopening fails too', async () => {
    const { idb, storage, progress, errors } = await open();

    idb.loseConnection();
    idb.refuseOpens();
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    await progress.flush();

    expect(storage.durable).toBe(false);
    expect(errors).toHaveLength(1);
    expect(progress.question('fil-fail/q3').seen).toBe(1);
  });

  it('does not retry a write that a full disk refused', async () => {
    const { idb, storage } = await open();
    const opens = idb.opens;

    idb.failNextWrite(new DOMException('Full', 'QuotaExceededError'));
    await expect(storage.write({ put: { lessons: [lesson] } })).rejects.toThrow('Full');

    expect(idb.dumpStore('lessons')).toEqual([]);
    expect(idb.opens).toBe(opens);
  });
});

describe('Two tabs on one device', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function openTwo() {
    const ls = createFakeLocalStorage();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', createFakeIndexedDB().factory);
    const openTab = () => openLearnerProgress({ storage: createBrowserStorage(), curriculum: appCurriculum });
    return { ls, first: await openTab(), second: await openTab() };
  }

  it('keeps the words that each one learned', async () => {
    const { ls, first, second } = await openTwo();

    first.record({ type: 'word', wordId: 'talib', correct: true });
    second.record({ type: 'word', wordId: 'bab', correct: false });
    await Promise.all([first.flush(), second.flush()]);

    expect(JSON.parse(ls.dump()['nahw-words']!)).toEqual({ talib: 'known', bab: 'missed' });
  });

  it('keeps the hints that each one showed, without repeats', async () => {
    const { ls, first, second } = await openTwo();

    first.record({ type: 'hint', hint: 'choice' });
    second.record({ type: 'hint', hint: 'choice' });
    second.record({ type: 'hint', hint: 'find' });
    await Promise.all([first.flush(), second.flush()]);

    expect(JSON.parse(ls.dump()['nahw-hints']!)).toEqual(['choice', 'find']);
  });
});

describe('Deleting all progress from the browser', () => {
  const prevLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const question = { key: 'fil-fail/q3', box: 1, due: 100, seen: 1, right: 1 };
  const lesson = { key: 'fil-fail', best: 0.9, step: 0, updated: 42 };
  const seedLs = { 'nahw-words': '{"talib":"known"}', 'nahw-hints': '["choice"]' };

  afterEach(() => {
    if (prevLocalStorageDesc) {
      Object.defineProperty(globalThis, 'localStorage', prevLocalStorageDesc);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
    vi.unstubAllGlobals();
  });

  const seededIdb = () => createFakeIndexedDB({ seed: { questions: [question], lessons: [lesson] } });
  const openProgress = () =>
    openLearnerProgress({ storage: createBrowserStorage(), curriculum: appCurriculum, onWriteError: () => {} });

  it('still empties the disk after an earlier save failed', async () => {
    const ls = createFakeLocalStorage({ seed: seedLs });
    const idb = seededIdb();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', idb.factory);
    const progress = await openProgress();

    idb.failNextWrite();
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    await progress.flush();
    expect(progress.durable).toBe(false);
    await progress.reset();

    expect(idb.dumpStore('questions')).toEqual([]);
    expect(idb.dumpStore('lessons')).toEqual([]);
    expect(ls.dump()).toEqual({ 'nahw-words': '{}', 'nahw-hints': '[]' });
  });

  it('rejects and keeps everything when the delete itself fails', async () => {
    const ls = createFakeLocalStorage({ seed: seedLs });
    const idb = seededIdb();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', idb.factory);
    const progress = await openProgress();

    idb.failNextWrite();
    await expect(progress.reset()).rejects.toThrow('QuotaExceededError');

    expect(idb.dumpStore('questions')).toEqual([question]);
    expect(idb.dumpStore('lessons')).toEqual([lesson]);
    expect(ls.dump()).toEqual(seedLs);
    expect(progress.question('fil-fail/q3').seen).toBe(1);
    expect(progress.snapshot().words.get('talib')).toBe('known');
  });

  it('clears the words when IndexedDB is missing', async () => {
    const ls = createFakeLocalStorage({ seed: seedLs });
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('indexedDB', undefined);
    const progress = await openProgress();

    await expect(progress.reset()).resolves.toBeUndefined();

    expect(ls.dump()).toEqual({ 'nahw-words': '{}', 'nahw-hints': '[]' });
    expect(progress.snapshot().words.size).toBe(0);
  });

  it('empties the IndexedDB stores when localStorage is blocked', async () => {
    const idb = seededIdb();
    vi.stubGlobal('indexedDB', idb.factory);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
    const progress = await openProgress();

    await expect(progress.reset()).resolves.toBeUndefined();

    expect(idb.dumpStore('questions')).toEqual([]);
    expect(idb.dumpStore('lessons')).toEqual([]);
    expect(progress.question('fil-fail/q3').seen).toBe(0);
  });
});

describe('LearnerProgress backup validation & queue ordering', () => {
  it('rejects malformed backups without altering existing state', async () => {
    const storage = createMemoryStorage({
      questions: [{ key: 'fil-fail/q3', box: 1, due: 100, seen: 1, right: 1 }],
      lessons: [{ key: 'fil-fail', best: 0.9, step: 1, updated: 10 }],
      words: { talib: 'known' },
      hints: ['choice'],
    });
    const progress = await openLearnerProgress({ storage, curriculum: appCurriculum });

    const invalidPayloads = [
      '{broken',
      JSON.stringify({ app: 'other', version: 1, questions: [], lessons: [] }),
      JSON.stringify({ app: 'nahw', version: 2, questions: [], lessons: [] }),
      JSON.stringify({ app: 'nahw', version: 1, questions: {}, lessons: [] }),
      JSON.stringify({ app: 'nahw', version: 1, questions: [], lessons: {} }),
    ];

    for (const payload of invalidPayloads) {
      await expect(progress.importBackup(payload)).resolves.toBe(false);
    }

    expect(progress.question('fil-fail/q3')).toMatchObject({ box: 1, seen: 1, right: 1 });
    expect(progress.snapshot().lessons.get('fil-fail')?.best).toBe(0.9);
    expect(progress.snapshot().words.get('talib')).toBe('known');
    expect(progress.snapshot().hints.has('choice')).toBe(true);
    expect(storage.peek().lessons).toEqual([{ key: 'fil-fail', best: 0.9, step: 1, updated: 10 }]);
  });

  it('filters out invalid question and lesson records while importing valid ones', async () => {
    const storage = createMemoryStorage();
    const progress = await openLearnerProgress({ storage, curriculum: appCurriculum });

    const backup = JSON.stringify({
      app: 'nahw',
      version: 1,
      questions: [
        { key: 'fil-fail/q3', box: 2, due: 500, seen: 3, right: 2 },
        { box: 1, due: 100, seen: 1, right: 1 }, // missing key
        { key: 42, box: 1, due: 100, seen: 1, right: 1 }, // non-string key
        { key: 'fil-fail/q4', box: null, due: 100, seen: 1, right: 1 }, // NaN/Infinity serialized as null
        { key: 'fil-fail/q5', box: 1, due: '100', seen: 1, right: 1 }, // non-number field
      ],
      lessons: [
        { key: 'fil-fail', best: 0.85, step: 2, updated: 123 },
        { best: 1, step: 0, updated: 1 }, // missing key
        { key: 'hal', best: null, step: 0, updated: 1 }, // non-finite number (null)
        { key: 'fail', best: '0.9', step: 0, updated: 1 }, // non-number field
      ],
      words: { talib: 'known' },
      hints: ['help-exists'],
    });

    await expect(progress.importBackup(backup)).resolves.toBe(true);

    expect(progress.question('fil-fail/q3')).toMatchObject({ box: 2, seen: 3, right: 2 });
    expect(progress.question('fil-fail/q4').seen).toBe(0);
    expect(progress.question('fil-fail/q5').seen).toBe(0);
    expect(progress.snapshot().lessons.get('fil-fail')?.best).toBe(0.85);
    expect(progress.snapshot().lessons.get('hal')?.visited).toBe(false);
    expect(progress.snapshot().lessons.get('fail')?.visited).toBe(false);
    expect(storage.peek().questions).toEqual([{ key: 'fil-fail/q3', box: 2, due: 500, seen: 3, right: 2 }]);
    expect(storage.peek().lessons).toEqual([{ key: 'fil-fail', best: 0.85, step: 2, updated: 123 }]);
  });

  it('serializes record() and reset() in strict FIFO queue order', async () => {
    const inner = createMemoryStorage();
    let releaseFirstPut!: () => void;
    const firstPutGate = new Promise<void>((resolve) => {
      releaseFirstPut = resolve;
    });
    let putCount = 0;
    let replaceCalled = false;

    const storage: typeof inner = {
      get durable() {
        return inner.durable;
      },
      onDurabilityChange: (listener) => inner.onDurabilityChange(listener),
      read: (buckets) => inner.read(buckets),
      requestPersistence: () => inner.requestPersistence(),
      peek: () => inner.peek(),
      failNext: (op, err) => inner.failNext(op, err),
      setDurable: (d) => inner.setDurable(d),
      async write(change: StorageChange): Promise<void> {
        if ('put' in change && putCount === 0) {
          putCount++;
          await firstPutGate;
        }
        if ('replace' in change) replaceCalled = true;
        return inner.write(change);
      },
    };

    const progress = await openLearnerProgress({ storage, curriculum: appCurriculum });

    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    const resetDone = progress.reset();

    await Promise.resolve();
    await Promise.resolve();
    expect(replaceCalled).toBe(false);

    releaseFirstPut();
    await resetDone;

    expect(replaceCalled).toBe(true);
    expect(storage.peek().questions).toEqual([]);
    expect(progress.question('fil-fail/q3')).toMatchObject({ box: 0, seen: 0, right: 0 });
    expect(progress.snapshot().dueKeys).toEqual([]);
  });

  it('hardens backup schema: rejects negative/fractional/out-of-range values, clamps box, strips extra keys, ignores array/proto words and unknown hints', async () => {
    const storage = createMemoryStorage();
    const progress = await openLearnerProgress({ storage, curriculum: appCurriculum });

    const invalidQuestionsAndLessons = JSON.stringify({
      app: 'nahw',
      version: 1,
      questions: [
        { key: 'fil-fail/q3', box: 99, due: 0, seen: 5, right: 7, extra: 'evil' },
        { key: 'fil-fail/q4', box: -1, due: 100, seen: 1, right: 1 },
        { key: 'fil-fail/q5', box: 1.5, due: 100, seen: 1, right: 1 },
        { key: 'fil-fail/q6', box: 1, due: 100, seen: -2, right: 0 },
      ],
      lessons: [
        { key: 'fil-fail', best: 0.9, step: 2, updated: 50, extra: 'evil' },
        { key: 'hal', best: 1.5, step: 0, updated: 1 },
        { key: 'fail', best: -0.1, step: 0, updated: 1 },
        { key: 'khabar', best: 0.5, step: 1.5, updated: 1 },
        { key: 'mubtada', best: 0.5, step: -1, updated: 1 },
      ],
      words: ['known'],
      hints: ['choice', 'not-a-hint'],
    });

    await expect(progress.importBackup(invalidQuestionsAndLessons)).resolves.toBe(true);

    expect(storage.peek().questions).toEqual([{ key: 'fil-fail/q3', box: 5, due: 0, seen: 5, right: 5 }]);
    expect(storage.peek().lessons).toEqual([{ key: 'fil-fail', best: 0.9, step: 2, updated: 50 }]);
    expect(storage.peek().words).toEqual({});
    expect(storage.peek().hints).toEqual(['choice']);

    // Advancing an imported clamped box=5 question must produce a finite due timestamp, never NaN.
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    expect(Number.isFinite(progress.question('fil-fail/q3').due)).toBe(true);
    expect(progress.question('fil-fail/q3').box).toBe(5);

    // Rejects __proto__ keys while keeping valid word entries.
    const protoWordsJson =
      '{"app":"nahw","version":1,"questions":[],"lessons":[],"words":{"__proto__":"known","bab":"known"}}';
    await expect(progress.importBackup(protoWordsJson)).resolves.toBe(true);
    expect(Object.keys(storage.peek().words)).toEqual(['bab']);
    expect(Object.fromEntries(progress.snapshot().words)).toEqual({ bab: 'known' });
  });

  it('keeps memory and storage aligned when record() fires while reset() or importBackup() is pending', async () => {
    for (const op of ['reset', 'import'] as const) {
      const inner = createMemoryStorage();
      let releaseReplace!: () => void;
      let replaceGate = new Promise<void>((resolve) => {
        releaseReplace = resolve;
      });
      let gateActive = true;

      const storage: typeof inner = {
        get durable() {
          return inner.durable;
        },
        onDurabilityChange: (listener) => inner.onDurabilityChange(listener),
        read: (buckets) => inner.read(buckets),
        requestPersistence: () => inner.requestPersistence(),
        peek: () => inner.peek(),
        failNext: (kind, err) => inner.failNext(kind, err),
        setDurable: (d) => inner.setDurable(d),
        async write(change: StorageChange): Promise<void> {
          if ('replace' in change && gateActive) {
            gateActive = false;
            await replaceGate;
          }
          return inner.write(change);
        },
      };

      const progress = await openLearnerProgress({ storage, curriculum: appCurriculum });
      const pending =
        op === 'reset'
          ? progress.reset()
          : progress.importBackup(
              JSON.stringify({ app: 'nahw', version: 1, questions: [], lessons: [], words: {}, hints: [] }),
            );

      progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
      releaseReplace();
      await pending;
      await progress.flush();

      expect(progress.question('fil-fail/q3').seen).toBe(1);
      expect(storage.peek().questions).toHaveLength(1);
      expect(storage.peek().questions[0]).toMatchObject({ key: 'fil-fail/q3', seen: 1, right: 1, box: 1 });
    }
  });
});
