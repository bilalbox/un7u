/**
 * Deep Learner Progress module (plain TypeScript, zero Svelte runes).
 * Owns spaced-repetition scheduling (Leitner boxes), Lesson Mastery,
 * Drill Passage unlocking, Example spoiler gating, Warm-Up word knowledge,
 * interface hints, and rollback-safe JSON v1 backup/import/reset.
 */
import type { Collection, DrillWord, Lesson, Passage } from '../content/types';
import type { Fade } from './irab';
import {
  createMemoryStorage,
  type LessonRecord,
  type QuestionRecord,
  type Storage,
  type WordState,
} from './storage';

// ---------------------------------------------------------------- scheduling constants & math

const DAY = 86_400_000;
/** Share of right answers that completes a Lesson. */
export const PASS = 0.8;
/** Days to wait after reaching each Leitner box. */
export const WAIT = [0, 1, 3, 7, 16, 35] as const;
/** From this box on, a question counts as mastered. */
export const MASTERED = 3;
/** Passage words to know for full Mastery marks, or more known less well. */
const ENOUGH_WORDS = 20;

export type Status = 'new' | 'started' | 'done' | 'mastered';
export type Way = 'choice' | 'find' | 'cloze' | 'type' | 'roles' | 'endings';
export type Tip = 'help-exists' | 'help-toggle';
export type Hint = Way | Tip;

const KNOWN_HINT_MAP: Record<Hint, true> = {
  choice: true,
  find: true,
  cloze: true,
  type: true,
  roles: true,
  endings: true,
  'help-exists': true,
  'help-toggle': true,
};
const KNOWN_HINTS: ReadonlySet<string> = new Set(Object.keys(KNOWN_HINT_MAP));

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

function sanitizeQuestion(raw: unknown): QuestionRecord | null {
  if (!isPlainObject(raw)) return null;
  const { key, box, due, seen, right } = raw;
  if (typeof key !== 'string' || key.length === 0) return null;
  if (!isNonNegInt(box) || typeof due !== 'number' || !Number.isFinite(due)) return null;
  if (!isNonNegInt(seen) || !isNonNegInt(right)) return null;
  return {
    key,
    box: Math.min(box, WAIT.length - 1),
    due,
    seen,
    right: Math.min(right, seen),
  };
}

function sanitizeLesson(raw: unknown): LessonRecord | null {
  if (!isPlainObject(raw)) return null;
  const { key, best, step, updated } = raw;
  if (typeof key !== 'string' || key.length === 0) return null;
  if (typeof best !== 'number' || !Number.isFinite(best) || best < 0 || best > 1) return null;
  if (!isNonNegInt(step) || typeof updated !== 'number' || !Number.isFinite(updated) || updated < 0) return null;
  return { key, best, step, updated };
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function grade(
  record: QuestionRecord | undefined,
  key: string,
  correct: boolean,
  now: number,
): QuestionRecord {
  const r = record ?? { key, box: 0, due: 0, seen: 0, right: 0 };
  const next = { ...r, seen: r.seen + 1, right: r.right + (correct ? 1 : 0) };
  if (!correct) return { ...next, box: 0, due: now };
  // Repeating a quiz on the same day is fine but does not count as remembering.
  if (now < r.due) return next;
  const box = Math.min(r.box + 1, WAIT.length - 1);
  return { ...next, box, due: startOfDay(now) + WAIT[box]! * DAY };
}

/** Harakat fading level for a Leitner box. */
export const fadeFor = (box: number): Fade => (box >= MASTERED ? 2 : box >= 1 ? 1 : 0);

// ---------------------------------------------------------------- types

export interface QuestionProgress {
  readonly box: number;
  readonly due: number;
  readonly seen: number;
  readonly right: number;
  /** 0 = due now, 1 = unseen/new, 2 = scheduled for later. */
  readonly rank: 0 | 1 | 2;
  /** Harakat fade level derived from `box` (caller overrides to 0 when harakat === 'full'). */
  readonly fade: Fade;
}

export interface LessonProgress {
  readonly id: string;
  readonly status: Status;
  readonly done: boolean;
  readonly visited: boolean;
  readonly mastery: number;
  readonly best: number;
  readonly step: number;
  readonly updated: number;
}

export interface DrillStatus {
  readonly open: number;
  readonly total: number;
  readonly known: number;
}

export interface ProgressSnapshot {
  readonly dueKeys: readonly string[];
  readonly currentLesson: Lesson;
  readonly overallMastery: number;
  readonly unitMastery: ReadonlyMap<number, number>;
  readonly lessons: ReadonlyMap<string, LessonProgress>;
  readonly drills: Readonly<Record<Collection, DrillStatus>>;
  readonly nextUnlock: { readonly lessons: readonly Lesson[]; readonly words: number } | null;
  readonly knownRoles: ReadonlySet<string>;
  readonly words: ReadonlyMap<string, WordState>;
  readonly hints: ReadonlySet<Hint>;
}

export type ProgressEvent =
  | { readonly type: 'answer'; readonly key: string; readonly correct: boolean }
  | { readonly type: 'step'; readonly lessonId: string; readonly step: number }
  | { readonly type: 'quiz'; readonly lessonId: string; readonly share: number }
  | { readonly type: 'word'; readonly wordId: string; readonly correct: boolean }
  | { readonly type: 'hint'; readonly hint: Hint };

export interface ProgressCurriculum {
  readonly lessons: readonly Lesson[];
  readonly drills: Readonly<Record<Collection, readonly Passage[]>>;
  readonly askedIn: ReadonlyMap<string, readonly Lesson[]>;
  authoredKeys(lessonId: string): readonly string[];
  drillKeysForLesson(lessonId: string): readonly string[];
  drillKey(passageId: string, wordIndex: number): string;
  isActiveKey(key: string): boolean;
}

export type Clock = () => number;

export interface TestClock {
  readonly now: Clock;
  advanceDays(days: number): void;
  advanceMs(ms: number): void;
  set(time: number | Date): void;
}

export function createClock(start: number | Date = Date.now()): TestClock {
  let current = typeof start === 'number' ? start : start.getTime();
  return {
    now: () => current,
    advanceDays(days: number) {
      current += days * DAY;
    },
    advanceMs(ms: number) {
      current += ms;
    },
    set(time: number | Date) {
      current = typeof time === 'number' ? time : time.getTime();
    },
  };
}

export type ProgressBucket = 'questions' | 'lessons' | 'words' | 'hints' | 'durability' | 'all';

export interface ProgressOptions {
  readonly storage?: Storage;
  readonly curriculum: ProgressCurriculum;
  readonly clock?: Clock;
  readonly onWriteError?: (error: unknown) => void;
}

export interface LearnerProgress {
  readonly durable: boolean;
  snapshot(): ProgressSnapshot;
  question(key: string): QuestionProgress;
  missingFor(word: Pick<DrillWord, 'needs'>): readonly Lesson[];
  closedBy(sentenceKey: string): Lesson | undefined;
  canPractise(lesson: Lesson, exampleId: string): boolean;
  record(event: ProgressEvent): void;
  flush(): Promise<void>;
  exportBackup(): string;
  importBackup(json: string): Promise<boolean>;
  reset(): Promise<void>;
  subscribe(listener: (bucket: ProgressBucket) => void): () => void;
}

interface BackupV1 {
  app: 'nahw';
  version: 1;
  questions: QuestionRecord[];
  lessons: LessonRecord[];
  words?: Record<string, WordState>;
  hints?: string[];
}

const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);

/** Opens and hydrates a LearnerProgress instance from `storage`. */
export async function openLearnerProgress(options: ProgressOptions): Promise<LearnerProgress> {
  const storage = options.storage ?? createMemoryStorage();
  const { curriculum } = options;
  const clock: Clock = options.clock ?? Date.now;
  const onWriteError = options.onWriteError ?? ((err) => console.warn('Progress could not be saved', err));

  const lessonById = new Map(curriculum.lessons.map((l) => [l.id, l]));
  const units = new Map<number, Lesson[]>();
  for (const lesson of curriculum.lessons) {
    const arr = units.get(lesson.unit);
    if (arr) arr.push(lesson);
    else units.set(lesson.unit, [lesson]);
  }

  const questions = new Map<string, QuestionRecord>();
  const lessons = new Map<string, LessonRecord>();
  const words = new Map<string, WordState>();
  const hints = new Set<Hint>();

  try {
    const loaded = await storage.read(['questions', 'lessons', 'words', 'hints']);
    for (const r of loaded.questions) questions.set(r.key, r);
    for (const r of loaded.lessons) lessons.set(r.key, r);
    for (const [id, st] of Object.entries(loaded.words)) words.set(id, st);
    for (const h of loaded.hints) hints.add(h as Hint);
  } catch (err) {
    onWriteError(err);
  }
  // Storage could be read, so there may be something on it.
  const opened = storage.durable;

  const listeners = new Set<(bucket: ProgressBucket) => void>();
  let revision = 0;
  let cachedRev = -1;
  let cachedStatic: Omit<ProgressSnapshot, 'dueKeys'> | null = null;

  function notify(bucket: ProgressBucket) {
    revision++;
    for (const fn of listeners) fn(bucket);
  }

  storage.onDurabilityChange(() => notify('durability'));

  // Serialized FIFO write queue so fire-and-forget writes never race with import/reset.
  let queue: Promise<void> = Promise.resolve();
  let pendingReplace = 0;
  function enqueue(op: () => Promise<void>, swallowError: boolean): Promise<void> {
    const next = queue.then(op);
    queue = next.catch(() => {});
    return swallowError ? next.catch((err) => onWriteError(err)) : next;
  }

  const strength = (key: string): number => Math.min(questions.get(key)?.box ?? 0, MASTERED) / MASTERED;
  const isDone = (id: string): boolean => (lessons.get(id)?.best ?? 0) >= PASS;
  const isOpen = (w: DrillWord): boolean => w.role !== undefined && (w.needs ?? []).every(isDone);

  function computeMastery(lesson: Lesson): number {
    const written = curriculum.authoredKeys(lesson.id).map(strength);
    const own = written.length ? sum(written) / written.length : 0;
    const drillKeys = curriculum.drillKeysForLesson(lesson.id);
    if (!drillKeys.length) return own;
    const practice = Math.min(1, sum(drillKeys.map(strength)) / Math.min(ENOUGH_WORDS, drillKeys.length));
    return (own + practice) / 2;
  }

  function computeCurrentLesson(): Lesson {
    const open = (l: Lesson) => !isDone(l.id);
    const last = [...lessons.values()].sort((a, b) => b.updated - a.updated)[0];
    const from = last ? curriculum.lessons.findIndex((l) => l.id === last.key) : -1;
    return curriculum.lessons.slice(Math.max(0, from)).find(open) ?? curriculum.lessons.find(open) ?? curriculum.lessons[0]!;
  }

  function computeNextUnlock(): { readonly lessons: readonly Lesson[]; readonly words: number } | null {
    const sets = new Map<string, number>();
    for (const list of Object.values(curriculum.drills)) {
      for (const p of list) {
        for (const w of p.words) {
          const missing = w.needs?.filter((id) => !isDone(id)) ?? [];
          if (missing.length) {
            const k = missing.join(' ');
            sets.set(k, (sets.get(k) ?? 0) + 1);
          }
        }
      }
    }
    const order = (ids: string[]) => Math.max(...ids.map((id) => curriculum.lessons.findIndex((l) => l.id === id)));
    const best = [...sets]
      .map(([k, count]) => ({ ids: k.split(' '), words: count }))
      .sort((a, b) => a.ids.length - b.ids.length || order(a.ids) - order(b.ids))[0];
    return best ? { lessons: best.ids.map((id) => lessonById.get(id)!), words: best.words } : null;
  }

  function computeStatic(): Omit<ProgressSnapshot, 'dueKeys'> {
    if (cachedStatic && cachedRev === revision) return cachedStatic;

    const lessonMap = new Map<string, LessonProgress>();
    let totalMastery = 0;
    for (const l of curriculum.lessons) {
      const rec = lessons.get(l.id);
      const mastery = computeMastery(l);
      totalMastery += mastery;
      const done = (rec?.best ?? 0) >= PASS;
      const status: Status = !rec ? 'new' : !done ? 'started' : mastery >= 1 ? 'mastered' : 'done';
      lessonMap.set(l.id, {
        id: l.id,
        status,
        done,
        visited: rec !== undefined,
        mastery,
        best: rec?.best ?? 0,
        step: rec?.step ?? 0,
        updated: rec?.updated ?? 0,
      });
    }

    const unitMastery = new Map<number, number>();
    for (const [unit, list] of units) {
      unitMastery.set(unit, sum(list.map((l) => lessonMap.get(l.id)!.mastery)) / list.length);
    }

    const drillMap = {} as Record<Collection, DrillStatus>;
    const knownRoles = new Set<string>();
    for (const [collection, list] of Object.entries(curriculum.drills) as [Collection, readonly Passage[]][]) {
      let open = 0;
      let total = 0;
      let known = 0;
      for (const p of list) {
        p.words.forEach((w, n) => {
          if (!w.role) return;
          total++;
          if (!isOpen(w)) return;
          open++;
          knownRoles.add(w.role);
          if ((questions.get(curriculum.drillKey(p.id, n))?.box ?? 0) > 0) known++;
        });
      }
      drillMap[collection] = { open, total, known };
    }

    cachedStatic = {
      currentLesson: computeCurrentLesson(),
      overallMastery: curriculum.lessons.length ? totalMastery / curriculum.lessons.length : 0,
      unitMastery,
      lessons: lessonMap,
      drills: drillMap,
      nextUnlock: computeNextUnlock(),
      knownRoles,
      words: new Map(words),
      hints: new Set(hints),
    };
    cachedRev = revision;
    return cachedStatic;
  }

  function touchLesson(lessonId: string, change: Partial<LessonRecord>): () => Promise<void> {
    const old = lessons.get(lessonId) ?? { key: lessonId, best: 0, step: 0, updated: 0 };
    const next: LessonRecord = { ...old, ...change, updated: clock() };
    lessons.set(lessonId, next);
    notify('lessons');
    return () => storage.write({ put: { lessons: [next] } });
  }

  function applyRecord(event: ProgressEvent): (() => Promise<void>) | null {
    switch (event.type) {
      case 'answer': {
        const next = grade(questions.get(event.key), event.key, event.correct, clock());
        questions.set(event.key, next);
        notify('questions');
        return () => storage.write({ put: { questions: [next] } });
      }
      case 'step': {
        return touchLesson(event.lessonId, { step: event.step });
      }
      case 'quiz': {
        const best = Math.max(lessons.get(event.lessonId)?.best ?? 0, event.share);
        const write = touchLesson(event.lessonId, { best, step: 0 });
        storage.requestPersistence();
        return write;
      }
      case 'word': {
        const state: WordState = event.correct ? 'known' : 'missed';
        words.set(event.wordId, state);
        notify('words');
        return () => storage.write({ merge: { words: { [event.wordId]: state } } });
      }
      case 'hint': {
        if (hints.has(event.hint)) return null;
        hints.add(event.hint);
        notify('hints');
        return () => storage.write({ merge: { hints: [event.hint] } });
      }
    }
  }

  const closedBy = (sentenceKey: string): Lesson | undefined =>
    curriculum.askedIn.get(sentenceKey)?.find((l) => !isDone(l.id));

  return {
    get durable() {
      return storage.durable;
    },
    snapshot(): ProgressSnapshot {
      const now = clock();
      const dueKeys = [...questions.values()]
        .filter((r) => r.due <= now && curriculum.isActiveKey(r.key))
        .sort((a, b) => a.due - b.due)
        .map((r) => r.key);
      return { ...computeStatic(), dueKeys };
    },
    question(key: string): QuestionProgress {
      const r = questions.get(key);
      if (!r) return { box: 0, due: 0, seen: 0, right: 0, rank: 1, fade: 0 };
      const rank: 0 | 1 | 2 = r.due <= clock() ? 0 : 2;
      return { box: r.box, due: r.due, seen: r.seen, right: r.right, rank, fade: fadeFor(r.box) };
    },
    missingFor(word: Pick<DrillWord, 'needs'>): readonly Lesson[] {
      return (word.needs ?? []).filter((id) => !isDone(id)).map((id) => lessonById.get(id)!);
    },
    closedBy,
    canPractise(lesson: Lesson, exampleId: string): boolean {
      const example = lesson.examples.find((e) => e.id === exampleId);
      return Boolean(example && !example.closing) && lessons.has(lesson.id) && !closedBy(`${lesson.id}/${exampleId}`);
    },
    record(event: ProgressEvent): void {
      if (pendingReplace === 0) {
        const write = applyRecord(event);
        if (write) void enqueue(write, true);
        return;
      }
      void enqueue(async () => {
        const write = applyRecord(event);
        if (write) await write();
      }, true);
    },
    flush(): Promise<void> {
      return queue;
    },
    exportBackup(): string {
      return JSON.stringify({
        app: 'nahw',
        version: 1,
        questions: [...questions.values()],
        lessons: [...lessons.values()],
        words: Object.fromEntries(words),
        hints: [...hints],
      } satisfies BackupV1);
    },
    async importBackup(json: string): Promise<boolean> {
      let data: unknown;
      try {
        data = JSON.parse(json) as unknown;
      } catch {
        return false;
      }
      if (!isPlainObject(data) || data.app !== 'nahw' || data.version !== 1 || !Array.isArray(data.questions) || !Array.isArray(data.lessons)) {
        return false;
      }
      const qs = data.questions.map(sanitizeQuestion).filter((r): r is QuestionRecord => r !== null);
      const ls = data.lessons.map(sanitizeLesson).filter((r): r is LessonRecord => r !== null);
      const nextWords: Record<string, WordState> = {};
      if (isPlainObject(data.words)) {
        for (const [id, st] of Object.entries(data.words)) {
          if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
          if (st === 'known' || st === 'missed') nextWords[id] = st;
        }
      }
      const nextHints: Hint[] = Array.isArray(data.hints)
        ? [...new Set(data.hints.filter((h): h is Hint => typeof h === 'string' && KNOWN_HINTS.has(h)))]
        : [];

      pendingReplace++;
      try {
        await enqueue(async () => {
          try {
            await storage.write({
              replace: { questions: qs, lessons: ls, words: nextWords, hints: nextHints },
            });
            questions.clear();
            for (const r of qs) questions.set(r.key, r);
            lessons.clear();
            for (const r of ls) lessons.set(r.key, r);
            words.clear();
            for (const [id, st] of Object.entries(nextWords)) words.set(id, st);
            hints.clear();
            for (const h of nextHints) hints.add(h);
            notify('all');
          } finally {
            pendingReplace--;
          }
        }, false);
      } catch (err) {
        onWriteError(err);
        return false;
      }
      return true;
    },
    async reset(): Promise<void> {
      pendingReplace++;
      await enqueue(async () => {
        try {
          try {
            await storage.write({ replace: { questions: [], lessons: [], words: {}, hints: [] } });
          } catch (err) {
            // Saved progress that could not be deleted would come back on the next visit.
            if (opened) throw err;
            // One of the two stores is blocked: clear the other, if it can be reached.
            await storage.write({ replace: { questions: [], lessons: [] } });
            await storage.write({ replace: { words: {}, hints: [] } });
          }
          questions.clear();
          lessons.clear();
          words.clear();
          hints.clear();
          notify('all');
        } finally {
          pendingReplace--;
        }
      }, false);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
