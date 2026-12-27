/**
 * Deep Practice Session module (plain TypeScript, zero Svelte runes):
 * - Shared RetryQueue state machine used by both Quiz and Warm-Up sessions
 * - Typed SessionMode descriptor (replacing scattered 5-way mode ternaries)
 * - Reload-safe Example/Passage search filtering via cached `examples.ts`
 * - Mastery growth computation, passages-met collection, and centralized step hooks
 */
import { drills, lessons } from '../content';
import type { Collection, DrillWord, Lesson, Locale, Passage, VocabWord } from '../content/types';
import { catalog } from './catalog';
import { loadIndex, loadPassageIndex, searchExamples } from './examples';
import type { Fade } from './irab';
import { PASS, type LearnerProgress, type ProgressSnapshot } from './progress';
import type { Item, QuestionCatalog, Rng } from './question';

const REVIEW_SIZE = 15;
const PRACTICE_SIZE = 10;
const DRILL_SIZE = 10;
const PER_PASSAGE = 4;

// ---------------------------------------------------------------- shared retry queue

export interface RetryQueue<T> {
  readonly queue: readonly T[];
  readonly total: number;
  readonly at: number;
  readonly current: T | undefined;
  readonly firstTry: number;
  readonly answered: boolean;
  readonly lastCorrect: boolean | null;
  readonly isRetry: boolean;
  readonly solved: number;
  readonly done: boolean;
  readonly isLast: boolean;
  record(correct: boolean): RetryQueue<T>;
  advance(): RetryQueue<T>;
}

function makeRetryQueue<T>(
  queue: readonly T[],
  total: number,
  at: number,
  firstTry: number,
  answered: boolean,
  lastCorrect: boolean | null,
): RetryQueue<T> {
  const isRetry = at >= total;
  const solved = at - (queue.length - total) + (answered ? 1 : 0);
  const current = queue[at];
  const done = at >= queue.length;
  const isLast = at + 1 >= queue.length;

  const self: RetryQueue<T> = {
    queue,
    total,
    at,
    current,
    firstTry,
    answered,
    lastCorrect,
    isRetry,
    solved,
    done,
    isLast,
    record(correct: boolean) {
      if (answered || current === undefined) return self;
      const nextQueue = correct ? queue : [...queue, current];
      const nextFirstTry = !isRetry && correct ? firstTry + 1 : firstTry;
      return makeRetryQueue(nextQueue, total, at, nextFirstTry, true, correct);
    },
    advance() {
      if (done) return self;
      return makeRetryQueue(queue, total, at + 1, firstTry, false, null);
    },
  };
  return self;
}

export function createRetryQueue<T>(items: readonly T[]): RetryQueue<T> {
  return makeRetryQueue([...items], items.length, 0, 0, false, null);
}

// ---------------------------------------------------------------- session builders

export interface SessionBuildDeps {
  readonly progress: LearnerProgress;
  readonly harakat: 'fade' | 'full';
  readonly catalog?: QuestionCatalog;
  readonly rng?: Rng;
}

const fadeOf = ({ progress, harakat }: SessionBuildDeps) => (key: string): Fade =>
  harakat === 'full' ? 0 : progress.question(key).fade;

export function buildLessonQuiz(lesson: Lesson, deps: SessionBuildDeps): Item[] {
  return (deps.catalog ?? catalog).lessonQuiz(lesson, { levelOf: fadeOf(deps), rng: deps.rng });
}

export function buildReviewQuiz(deps: SessionBuildDeps): Item[] {
  const cat = deps.catalog ?? catalog;
  const snap = deps.progress.snapshot();
  const levelOf = fadeOf(deps);
  return cat.spread(
    snap.dueKeys
      .slice(0, REVIEW_SIZE)
      .map((key) =>
        cat.resolve(key, {
          levelOf,
          seenOf: (k) => deps.progress.question(k).seen,
          knownRoles: snap.knownRoles,
          rng: deps.rng,
        }),
      )
      .filter((i): i is Item => i !== undefined),
    deps.rng,
  );
}

export function buildPracticeQuiz(keys: readonly string[] | null, deps: SessionBuildDeps): Item[] {
  const cat = deps.catalog ?? catalog;
  const levelOf = fadeOf(deps);
  const rank = (i: Item) => deps.progress.question(i.key).rank;
  const wanted = keys ? new Set(keys) : null;

  const picked = lessons.flatMap((lesson) => {
    const items = cat.derived(lesson, { levelOf, rng: deps.rng });
    return lesson.examples
      .filter((e) => deps.progress.canPractise(lesson, e.id) && (!wanted || wanted.has(`${lesson.id}/${e.id}`)))
      .flatMap((e) => {
        const own = cat.shuffle(items.filter((i) => i.exampleId === e.id), deps.rng);
        const whole = own.filter((i) => i.question.type === 'label');
        const best = (whole.length ? whole : own).sort((a, b) => rank(a) - rank(b))[0];
        return best ? [best] : [];
      });
  });
  return cat.spread(cat.shuffle(picked, deps.rng).sort((a, b) => rank(a) - rank(b)).slice(0, PRACTICE_SIZE), deps.rng);
}

const isOpenDrillWord = (word: DrillWord, progress: LearnerProgress, lessonId?: string): boolean =>
  Boolean(word.role) &&
  (!lessonId || (word.needs?.includes(lessonId) ?? false)) &&
  progress.missingFor(word).length === 0;

function packOpenDrillPassages(
  pool: readonly { collection: Collection; passage: Passage }[],
  deps: SessionBuildDeps,
  lessonId?: string,
): Item[] {
  const cat = deps.catalog ?? catalog;
  const snap = deps.progress.snapshot();
  const levelOf = fadeOf(deps);
  const rank = (p: Passage, n: number) =>
    deps.progress.question(cat.keyOf({ kind: 'drill', passageId: p.id, wordIndex: n })).rank;

  const candidates = cat
    .shuffle(pool, deps.rng)
    .map(({ collection, passage }) => {
      const open = passage.words.flatMap((w, n) => (isOpenDrillWord(w, deps.progress, lessonId) ? [n] : []));
      if (!open.length) return { collection, passage, best: 99, words: [] as number[] };
      const best = Math.min(...open.map((n) => rank(passage, n)));
      const words = open.filter((n) => rank(passage, n) === best);
      return {
        collection,
        passage,
        best,
        words: cat.shuffle(words, deps.rng).slice(0, PER_PASSAGE).sort((a, b) => a - b),
      };
    })
    .filter((c) => c.words.length > 0)
    .sort((a, b) => a.best - b.best || b.words.length - a.words.length);

  const items: Item[] = [];
  for (const { collection, passage, words } of candidates) {
    if (items.length && items.length + words.length > DRILL_SIZE) continue;
    for (const n of words) {
      const key = cat.keyOf({ kind: 'drill', passageId: passage.id, wordIndex: n });
      items.push(
        cat.drillItem(collection, passage, n, {
          seen: deps.progress.question(key).seen,
          level: levelOf(key),
          knownRoles: snap.knownRoles,
          rng: deps.rng,
        }),
      );
    }
    if (items.length >= DRILL_SIZE) break;
  }
  return items;
}

/** Counts how many Drill Passage words needing `lesson` currently have all prerequisites done. */
export function openLessonDrillCount(lesson: Lesson, progress: LearnerProgress): number {
  let count = 0;
  for (const list of Object.values(drills)) {
    for (const passage of list) {
      for (const w of passage.words) {
        if (isOpenDrillWord(w, progress, lesson.id)) count++;
      }
    }
  }
  return count;
}

export function buildDrillQuiz(collection: Collection, deps: SessionBuildDeps): Item[] {
  const pool = drills[collection].map((passage) => ({ collection, passage }));
  return packOpenDrillPassages(pool, deps);
}

/** Builds up to DRILL_SIZE (10) i'rab items from unlocked Drill Passage words needing `lesson`. */
export function buildLessonDrill(lesson: Lesson, deps: SessionBuildDeps): Item[] {
  const pool = (Object.entries(drills) as [Collection, Passage[]][]).flatMap(([collection, list]) =>
    list.map((passage) => ({ collection, passage })),
  );
  return packOpenDrillPassages(pool, deps, lesson.id);
}

export function buildFreeDrill(
  from: Collection | 'found',
  ids: readonly string[] | null,
  deps: SessionBuildDeps,
): Item[] {
  const cat = deps.catalog ?? catalog;
  const snap = deps.progress.snapshot();
  const levelOf = fadeOf(deps);
  const rng = deps.rng ?? Math.random;
  const wanted = from === 'found' && ids ? new Set(ids) : null;
  const pool = (Object.entries(drills) as [Collection, Passage[]][])
    .filter(([collection]) => from === 'found' || from === collection)
    .flatMap(([collection, list]) => list.map((passage) => ({ collection, passage })))
    .filter(({ passage }) => !wanted || wanted.has(passage.id));

  const items: Item[] = [];
  for (const { collection, passage } of cat.shuffle(pool, rng)) {
    if (items.length >= DRILL_SIZE) break;
    const asked = passage.words.flatMap((w, n) => (w.role ? [n] : []));
    const some = cat
      .shuffle(asked, rng)
      .slice(0, Math.min(PER_PASSAGE, DRILL_SIZE - items.length))
      .sort((a, b) => a - b);
    for (const n of some) {
      const key = cat.keyOf({ kind: 'drill', passageId: passage.id, wordIndex: n });
      const early = deps.progress.missingFor(passage.words[n]!);
      const seen = early.length ? Math.floor(rng() * 4) : deps.progress.question(key).seen;
      items.push(
        cat.drillItem(collection, passage, n, {
          seen,
          level: levelOf(key),
          knownRoles: snap.knownRoles,
          early,
          rng,
        }),
      );
    }
  }
  return items;
}

// ---------------------------------------------------------------- mode descriptor & session engine

export type SessionMode =
  | { readonly kind: 'lesson'; readonly lesson: Lesson }
  | { readonly kind: 'lesson-drill'; readonly lesson: Lesson }
  | { readonly kind: 'review' }
  | { readonly kind: 'drill'; readonly collection: Collection }
  | { readonly kind: 'free'; readonly from: Collection | 'found'; readonly query?: string }
  | { readonly kind: 'practice'; readonly query?: string };

export interface MasteryGain {
  readonly lesson: Lesson;
  readonly from: number;
  readonly to: number;
}

export interface PracticeSessionDeps extends SessionBuildDeps {
  /** Active page locales for reloadable `#practice?q=...` search index lookup. */
  readonly locales: readonly Locale[];
  /** Invoked on every step advance or restart (e.g. resets Help Language back to Arabic). */
  readonly onStep?: () => void;
}

export type BackPath = '' | 'drills' | 'examples' | `examples?q=${string}` | `lesson-${string}`;

export interface PracticeSession {
  readonly mode: SessionMode;
  readonly queue: RetryQueue<Item>;
  readonly before: ProgressSnapshot;
  /** Back route path (`''` for home, `'drills'`, `'lesson-<id>'`, or `'examples'` / `'examples?q=...'`). */
  readonly backPath: BackPath;
  /** Unique Drill Passages met during this session. */
  readonly passages: readonly Passage[];
  /** Whether the learner passed (only meaningful for `lesson` mode). */
  readonly passed: boolean;
  readonly share: number;
  /** Top lessons whose whole-percent Mastery grew since this session began. */
  masteryGrowth(wholePercent: (share: number) => number, limit?: number): readonly MasteryGain[];
  /** Records the current item's answer (updates retry queue + Learner Progress on first try). */
  answer(correct: boolean): PracticeSession;
  /** Advances to the next item (calls `onStep` and saves Lesson quiz completion at the end). */
  advance(): PracticeSession;
  /** Rebuilds the session cleanly with a fresh Mastery baseline and calls `onStep`. */
  restart(): Promise<PracticeSession>;
}

async function buildItemsForMode(mode: SessionMode, deps: PracticeSessionDeps): Promise<Item[]> {
  switch (mode.kind) {
    case 'lesson':
      return buildLessonQuiz(mode.lesson, deps);
    case 'lesson-drill':
      return buildLessonDrill(mode.lesson, deps);
    case 'review':
      return buildReviewQuiz(deps);
    case 'drill':
      return buildDrillQuiz(mode.collection, deps);
    case 'free': {
      const q = mode.query?.trim() ?? '';
      if (mode.from === 'found' && q) {
        const passages = await loadPassageIndex(...deps.locales);
        const ids = searchExamples(passages, q)
          .filter((p) => !deps.progress.closedBy(p.key))
          .map((p) => p.passage.id);
        return buildFreeDrill('found', ids, deps);
      }
      return buildFreeDrill(mode.from, null, deps);
    }
    case 'practice': {
      const q = mode.query?.trim() ?? '';
      if (q) {
        const index = await loadIndex(...deps.locales);
        const keys = searchExamples(index, q)
          .filter((e) => deps.progress.canPractise(e.lesson, e.example.id))
          .map((e) => e.key);
        return buildPracticeQuiz(keys, deps);
      }
      return buildPracticeQuiz(null, deps);
    }
  }
}

function backPathOf(mode: SessionMode): BackPath {
  if (mode.kind === 'lesson-drill') return `lesson-${mode.lesson.id}`;
  if (mode.kind === 'practice') {
    const q = mode.query?.trim() ?? '';
    return q ? `examples?q=${encodeURIComponent(q)}` : 'examples';
  }
  if (mode.kind === 'free') {
    if (mode.from === 'found') {
      const q = mode.query?.trim() ?? '';
      return q ? `examples?q=${encodeURIComponent(q)}` : 'examples';
    }
    return 'drills';
  }
  return '';
}

function makePracticeSession(
  mode: SessionMode,
  queue: RetryQueue<Item>,
  before: ProgressSnapshot,
  deps: PracticeSessionDeps,
): PracticeSession {
  const passages = [...new Set(queue.queue.map((i) => i.passage).filter((p): p is Passage => p !== undefined))];
  const share = queue.total > 0 ? queue.firstTry / queue.total : 0;
  const passed = share >= PASS;
  const backPath = backPathOf(mode);

  const self: PracticeSession = {
    mode,
    queue,
    before,
    backPath,
    passages,
    passed,
    share,
    masteryGrowth(wholePercent, limit = 4) {
      const now = deps.progress.snapshot();
      return lessons
        .map((lesson) => ({
          lesson,
          from: before.lessons.get(lesson.id)!.mastery,
          to: now.lessons.get(lesson.id)!.mastery,
        }))
        .filter(({ from, to }) => wholePercent(to) > wholePercent(from))
        .sort((a, b) => b.to - b.from - (a.to - a.from))
        .slice(0, limit);
    },
    answer(correct: boolean) {
      const item = queue.current;
      if (!item || queue.answered) return self;
      if (!queue.isRetry && !item.early?.length) {
        deps.progress.record({ type: 'answer', key: item.key, correct });
      }
      return makePracticeSession(mode, queue.record(correct), before, deps);
    },
    advance() {
      if (queue.done) return self;
      deps.onStep?.();
      const next = queue.advance();
      if (next.done && mode.kind === 'lesson' && next.total > 0) {
        deps.progress.record({ type: 'quiz', lessonId: mode.lesson.id, share: next.firstTry / next.total });
      }
      return makePracticeSession(mode, next, before, deps);
    },
    async restart() {
      deps.onStep?.();
      return openPracticeSession(mode, deps);
    },
  };
  return self;
}

export async function openPracticeSession(
  mode: SessionMode,
  deps: PracticeSessionDeps,
): Promise<PracticeSession> {
  const before = deps.progress.snapshot();
  const items = await buildItemsForMode(mode, deps);
  return makePracticeSession(mode, createRetryQueue(items), before, deps);
}

// ---------------------------------------------------------------- Warm-Up session

export interface WarmUpSessionDeps {
  readonly progress: LearnerProgress;
  readonly onStep?: () => void;
  readonly rng?: Rng;
}

export interface WarmUpSession {
  readonly queue: RetryQueue<VocabWord>;
  answer(correct: boolean): WarmUpSession;
  advance(): WarmUpSession;
}

function makeWarmUpSession(queue: RetryQueue<VocabWord>, deps: WarmUpSessionDeps): WarmUpSession {
  const self: WarmUpSession = {
    queue,
    answer(correct: boolean) {
      const word = queue.current;
      if (!word || queue.answered) return self;
      if (!queue.isRetry) deps.progress.record({ type: 'word', wordId: word.id, correct });
      return makeWarmUpSession(queue.record(correct), deps);
    },
    advance() {
      if (queue.done) return self;
      deps.onStep?.();
      return makeWarmUpSession(queue.advance(), deps);
    },
  };
  return self;
}

export function createWarmUpSession(words: readonly VocabWord[], deps: WarmUpSessionDeps): WarmUpSession {
  return makeWarmUpSession(createRetryQueue(catalog.shuffle(words, deps.rng)), deps);
}
