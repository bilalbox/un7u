/**
 * Deep Practice Session module (plain TypeScript, zero Svelte runes):
 * - Shared RetryQueue state machine used by both Practice Session and Warm-Up
 * - Curriculum-injected session builders (zero global curriculum coupling)
 * - Mode presentation descriptors (title, empty/done notes, backRoute, end actions)
 * - Cached per-item localized content loading and QuestionAttempt answer localization
 * - Mastery growth computation, passages-met collection, and centralized step hooks
 */
import {
  createAsyncCache,
  defaultContentLoader,
  type ContentLoader,
  type Explanations,
} from '../content';
import type { Collection, DrillTranslations, DrillWord, Lesson, Locale, Passage, VocabWord } from '../content/types';
import { appCurriculum, type Curriculum } from './curriculum';
import type { HelpLocale } from './display';
import { loadIndex, loadPassageIndex, searchExamples } from './examples';
import type { Fade } from './irab';
import { PASS, type LearnerProgress, type ProgressSnapshot } from './progress';
import type { AskedChoice, AttemptResult, Item, QuestionAttempt, Rng } from './question';
import { HOME_ROUTE, type Route, type SessionMode } from './route';

export type { SessionMode };

const REVIEW_SIZE = 15;
const PRACTICE_SIZE = 10;
const DRILL_SIZE = 10;
const PER_PASSAGE = 4;

/** Threshold above which a full verse/hadith translation starts collapsed in the quiz result panel. */
export const LONG_TRANSLATION = 280;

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
  readonly curriculum?: Curriculum;
  readonly rng?: Rng;
}

const fadeOf = ({ progress, harakat }: SessionBuildDeps) => (key: string): Fade =>
  harakat === 'full' ? 0 : progress.question(key).fade;

export function buildLessonQuiz(lesson: Lesson, deps: SessionBuildDeps): Item[] {
  const { catalog } = deps.curriculum ?? appCurriculum;
  return catalog.lessonQuiz(lesson, { levelOf: fadeOf(deps), rng: deps.rng });
}

export function buildReviewQuiz(deps: SessionBuildDeps): Item[] {
  const { catalog } = deps.curriculum ?? appCurriculum;
  const snap = deps.progress.snapshot();
  const levelOf = fadeOf(deps);
  return catalog.spread(
    snap.dueKeys
      .slice(0, REVIEW_SIZE)
      .map((key) =>
        catalog.resolve(key, {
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
  const { lessons, catalog } = deps.curriculum ?? appCurriculum;
  const levelOf = fadeOf(deps);
  const rank = (i: Item) => deps.progress.question(i.key).rank;
  const wanted = keys ? new Set(keys) : null;

  const picked = lessons.flatMap((lesson) => {
    const items = catalog.derived(lesson, { levelOf, rng: deps.rng });
    return lesson.examples
      .filter((e) => deps.progress.canPractise(lesson, e.id) && (!wanted || wanted.has(`${lesson.id}/${e.id}`)))
      .flatMap((e) => {
        const own = catalog.shuffle(items.filter((i) => i.exampleId === e.id), deps.rng);
        const whole = own.filter((i) => i.question.type === 'label');
        const best = (whole.length ? whole : own).sort((a, b) => rank(a) - rank(b))[0];
        return best ? [best] : [];
      });
  });
  return catalog.spread(catalog.shuffle(picked, deps.rng).sort((a, b) => rank(a) - rank(b)).slice(0, PRACTICE_SIZE), deps.rng);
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
  const { catalog } = deps.curriculum ?? appCurriculum;
  const snap = deps.progress.snapshot();
  const levelOf = fadeOf(deps);
  const rank = (p: Passage, n: number) =>
    deps.progress.question(catalog.keyOf({ kind: 'drill', passageId: p.id, wordIndex: n })).rank;

  const candidates = catalog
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
        words: catalog.shuffle(words, deps.rng).slice(0, PER_PASSAGE).sort((a, b) => a - b),
      };
    })
    .filter((c) => c.words.length > 0)
    .sort((a, b) => a.best - b.best || b.words.length - a.words.length);

  const items: Item[] = [];
  for (const { collection, passage, words } of candidates) {
    if (items.length && items.length + words.length > DRILL_SIZE) continue;
    for (const n of words) {
      const key = catalog.keyOf({ kind: 'drill', passageId: passage.id, wordIndex: n });
      items.push(
        catalog.drillItem(collection, passage, n, {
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
export function openLessonDrillCount(
  lesson: Lesson,
  progress: LearnerProgress,
  curriculum: Pick<Curriculum, 'drills'> = appCurriculum,
): number {
  let count = 0;
  for (const list of Object.values(curriculum.drills)) {
    for (const passage of list) {
      for (const w of passage.words) {
        if (isOpenDrillWord(w, progress, lesson.id)) count++;
      }
    }
  }
  return count;
}

/** Whether a lesson has unlocked Drill Passage words worth practising to raise Mastery. */
export function canDrillLesson(
  lesson: Lesson,
  progress: LearnerProgress,
  curriculum: Pick<Curriculum, 'drills'> = appCurriculum,
): boolean {
  const lp = progress.snapshot().lessons.get(lesson.id);
  return Boolean(lp?.done && lp.mastery < 1 && openLessonDrillCount(lesson, progress, curriculum) > 0);
}

export function buildDrillQuiz(collection: Collection, deps: SessionBuildDeps): Item[] {
  const { drills } = deps.curriculum ?? appCurriculum;
  const pool = drills[collection].map((passage) => ({ collection, passage }));
  return packOpenDrillPassages(pool, deps);
}

/** Builds up to DRILL_SIZE (10) i'rab items from unlocked Drill Passage words needing `lesson`. */
export function buildLessonDrill(lesson: Lesson, deps: SessionBuildDeps): Item[] {
  const { drills } = deps.curriculum ?? appCurriculum;
  const pool = (Object.entries(drills) as [Collection, readonly Passage[]][]).flatMap(([collection, list]) =>
    list.map((passage) => ({ collection, passage })),
  );
  return packOpenDrillPassages(pool, deps, lesson.id);
}

export function buildFreeDrill(
  from: Collection | 'found',
  ids: readonly string[] | null,
  deps: SessionBuildDeps,
): Item[] {
  const { drills, catalog } = deps.curriculum ?? appCurriculum;
  const snap = deps.progress.snapshot();
  const levelOf = fadeOf(deps);
  const rng = deps.rng ?? Math.random;
  const wanted = from === 'found' && ids ? new Set(ids) : null;
  const pool = (Object.entries(drills) as [Collection, readonly Passage[]][])
    .filter(([collection]) => from === 'found' || from === collection)
    .flatMap(([collection, list]) => list.map((passage) => ({ collection, passage })))
    .filter(({ passage }) => !wanted || wanted.has(passage.id));

  const items: Item[] = [];
  for (const { collection, passage } of catalog.shuffle(pool, rng)) {
    if (items.length >= DRILL_SIZE) break;
    const asked = passage.words.flatMap((w, n) => (w.role ? [n] : []));
    const some = catalog
      .shuffle(asked, rng)
      .slice(0, Math.min(PER_PASSAGE, DRILL_SIZE - items.length))
      .sort((a, b) => a - b);
    for (const n of some) {
      const key = catalog.keyOf({ kind: 'drill', passageId: passage.id, wordIndex: n });
      const early = deps.progress.missingFor(passage.words[n]!);
      const seen = early.length ? Math.floor(rng() * 4) : deps.progress.question(key).seen;
      items.push(
        catalog.drillItem(collection, passage, n, {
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

// ---------------------------------------------------------------- mode presentation & session engine

export interface MasteryGain {
  readonly lesson: Lesson;
  readonly from: number;
  readonly to: number;
}

export type SessionTitle =
  | { readonly kind: 'lesson'; readonly lesson: Lesson }
  | { readonly kind: 'collection'; readonly collection: Collection }
  | { readonly kind: 'examples' }
  | { readonly kind: 'review' };

export type SessionEmptyKey = 'drillsLocked' | 'lessonDrillLocked' | 'practiseNone' | 'reviewEmpty';
export type SessionDoneKey = 'drillDone' | 'tryDone' | 'practiceDone' | 'reviewDone' | 'passed' | 'notPassed';
export type SessionBackLabelKey = 'backToExamples' | 'backToLesson' | 'home';

export type SessionEndAction =
  | { readonly kind: 'next-lesson'; readonly lesson: Lesson; readonly route: Route; readonly primary: boolean }
  | { readonly kind: 'practise-lesson'; readonly route: Route; readonly primary: boolean }
  | { readonly kind: 'restart'; readonly labelKey: 'again' | 'drillAgain'; readonly primary: boolean }
  | { readonly kind: 'lesson-again'; readonly route: Route; readonly primary: boolean }
  | { readonly kind: 'back-to-examples'; readonly route: Route; readonly primary: boolean }
  | { readonly kind: 'back-to-lesson'; readonly route: Route; readonly primary: boolean }
  | { readonly kind: 'home'; readonly route: Route; readonly primary: boolean };

export interface SessionPresentation {
  readonly title: SessionTitle;
  readonly emptyKey: SessionEmptyKey;
  readonly doneKey: SessionDoneKey;
  readonly backRoute: Route;
  readonly backLabelKey: SessionBackLabelKey;
  readonly endActions: readonly SessionEndAction[];
}

export interface StepContent {
  readonly explanations: Explanations;
  readonly passageTranslations: Partial<Record<Locale, DrillTranslations>>;
}

export interface LocalizedAnswer {
  readonly result: AttemptResult;
  readonly passageTranslation?: string;
  readonly collapseTranslation: boolean;
  readonly whyLocale?: Locale;
}

export interface PracticeSessionDeps extends SessionBuildDeps {
  /** Active page locales for reloadable `#practice?q=...` search index lookup. */
  readonly locales: readonly Locale[];
  /** Cached content loader for localized wording and Drill Passage translations. */
  readonly content?: ContentLoader;
  /** Invoked on every step advance or restart (e.g. resets Help Language back to Arabic). */
  readonly onStep?: () => void;
}

export interface PracticeSession {
  readonly mode: SessionMode;
  readonly queue: RetryQueue<Item>;
  readonly before: ProgressSnapshot;
  /** Typed back route for TopBar and empty-state navigation. */
  readonly backRoute: Route;
  /** Mode-resolved presentation metadata (title, empty/done notes, and end-screen actions). */
  readonly presentation: SessionPresentation;
  /** Unique Drill Passages met during this session. */
  readonly passages: readonly Passage[];
  /** Whether the learner passed (only meaningful for `lesson` mode). */
  readonly passed: boolean;
  readonly share: number;
  /** Top lessons whose whole-percent Mastery grew since this session began. */
  masteryGrowth(wholePercent: (share: number) => number, limit?: number): readonly MasteryGain[];
  /**
   * Loads localized explanations for the active item and Drill Passage translations
   * across `locales`. Returns a stable cached Promise across immutable `answer()` calls
   * so submitting an answer never remounts the question UI; evicts on rejection for retries.
   */
  loadStepContent(locales: readonly Locale[]): Promise<StepContent>;
  /** Loads Drill Passage translations for the end-screen parsing review (cached). */
  loadPassageTranslations(locales: readonly Locale[]): Promise<Partial<Record<Locale, DrillTranslations>>>;
  /** Projects a submitted QuestionAttempt into localized verdict/explanation/passage translation. */
  localizeAnswer(attempt: QuestionAttempt, step: StepContent, locale: Locale): LocalizedAnswer | null;
  /** Records the current item's answer (updates retry queue + Learner Progress on first try). */
  answer(correct: boolean): PracticeSession;
  /** Advances to the next item (calls `onStep` and saves Lesson quiz completion at the end). */
  advance(): PracticeSession;
  /** Rebuilds the session cleanly with a fresh Mastery baseline and calls `onStep`. */
  restart(): Promise<PracticeSession>;
}

export function sessionTitleOf(mode: SessionMode): SessionTitle {
  switch (mode.kind) {
    case 'lesson':
    case 'lesson-drill':
      return { kind: 'lesson', lesson: mode.lesson };
    case 'drill':
      return { kind: 'collection', collection: mode.collection };
    case 'free':
      return mode.from === 'found' ? { kind: 'examples' } : { kind: 'collection', collection: mode.from };
    case 'practice':
      return { kind: 'examples' };
    case 'review':
      return { kind: 'review' };
  }
}

function emptyKeyOf(mode: SessionMode): SessionEmptyKey {
  switch (mode.kind) {
    case 'drill':
      return 'drillsLocked';
    case 'lesson-drill':
      return 'lessonDrillLocked';
    case 'practice':
      return 'practiseNone';
    default:
      return 'reviewEmpty';
  }
}

function doneKeyOf(mode: SessionMode, passed: boolean): SessionDoneKey {
  switch (mode.kind) {
    case 'drill':
    case 'lesson-drill':
      return 'drillDone';
    case 'free':
      return 'tryDone';
    case 'practice':
      return 'practiceDone';
    case 'review':
      return 'reviewDone';
    case 'lesson':
      return passed ? 'passed' : 'notPassed';
  }
}

function backRouteOf(mode: SessionMode): Route {
  if (mode.kind === 'lesson-drill') return { name: 'lesson', id: mode.lesson.id };
  if (mode.kind === 'practice') return { name: 'examples', query: mode.query?.trim() ?? '' };
  if (mode.kind === 'free') {
    if (mode.from === 'found') return { name: 'examples', query: mode.query?.trim() ?? '' };
    return { name: 'drills' };
  }
  return HOME_ROUTE;
}

function backLabelKeyOf(route: Route): SessionBackLabelKey {
  if (route.name === 'examples') return 'backToExamples';
  if (route.name === 'lesson') return 'backToLesson';
  return 'home';
}

function endActionsOf(
  mode: SessionMode,
  passed: boolean,
  backRoute: Route,
  progress: LearnerProgress,
  curriculum: Curriculum,
): readonly SessionEndAction[] {
  const actions: SessionEndAction[] = [];
  if (mode.kind === 'lesson') {
    const following = curriculum.nextLesson(mode.lesson.id);
    const hasNext = Boolean(passed && following);
    if (hasNext && following) {
      actions.push({
        kind: 'next-lesson',
        lesson: following,
        route: { name: 'lesson', id: following.id },
        primary: true,
      });
    }
    if (passed && openLessonDrillCount(mode.lesson, progress, curriculum) > 0) {
      actions.push({
        kind: 'practise-lesson',
        route: { name: 'lesson-drill', id: mode.lesson.id },
        primary: false,
      });
    }
    actions.push({ kind: 'restart', labelKey: 'again', primary: !hasNext });
    if (!passed) {
      actions.push({
        kind: 'lesson-again',
        route: { name: 'lesson', id: mode.lesson.id },
        primary: false,
      });
    }
    actions.push({ kind: 'home', route: HOME_ROUTE, primary: false });
    return actions;
  }

  if (mode.kind === 'practice' || mode.kind === 'free') {
    actions.push({ kind: 'restart', labelKey: 'drillAgain', primary: true });
    if (backRoute.name === 'examples') {
      actions.push({ kind: 'back-to-examples', route: backRoute, primary: false });
    }
    actions.push({ kind: 'home', route: HOME_ROUTE, primary: false });
    return actions;
  }

  if (mode.kind === 'drill') {
    actions.push({ kind: 'restart', labelKey: 'drillAgain', primary: true });
    actions.push({ kind: 'home', route: HOME_ROUTE, primary: false });
    return actions;
  }

  if (mode.kind === 'lesson-drill') {
    actions.push({ kind: 'restart', labelKey: 'drillAgain', primary: true });
    actions.push({
      kind: 'back-to-lesson',
      route: { name: 'lesson', id: mode.lesson.id },
      primary: false,
    });
    actions.push({ kind: 'home', route: HOME_ROUTE, primary: false });
    return actions;
  }

  actions.push({ kind: 'home', route: HOME_ROUTE, primary: true });
  return actions;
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

const EMPTY_EXPLANATIONS: Promise<Explanations> = Promise.resolve({});
const EMPTY_PASSAGE_TRANSLATIONS: Promise<Partial<Record<Locale, DrillTranslations>>> = Promise.resolve({});

function makePracticeSession(
  mode: SessionMode,
  queue: RetryQueue<Item>,
  before: ProgressSnapshot,
  deps: PracticeSessionDeps,
  stepCache: ReturnType<typeof createAsyncCache<StepContent>>,
): PracticeSession {
  const curriculum = deps.curriculum ?? appCurriculum;
  const content = deps.content ?? defaultContentLoader;
  const passages = [...new Set(queue.queue.map((i) => i.passage).filter((p): p is Passage => p !== undefined))];
  const share = queue.total > 0 ? queue.firstTry / queue.total : 0;
  const passed = share >= PASS;
  const backRoute = backRouteOf(mode);

  const presentation: SessionPresentation = {
    title: sessionTitleOf(mode),
    emptyKey: emptyKeyOf(mode),
    doneKey: doneKeyOf(mode, passed),
    backRoute,
    backLabelKey: backLabelKeyOf(backRoute),
    endActions: endActionsOf(mode, passed, backRoute, deps.progress, curriculum),
  };

  const loadPassageTranslations = (
    locales: readonly Locale[],
  ): Promise<Partial<Record<Locale, DrillTranslations>>> =>
    passages.length > 0 ? content.loadDrillTranslationsMany(locales) : EMPTY_PASSAGE_TRANSLATIONS;

  const self: PracticeSession = {
    mode,
    queue,
    before,
    backRoute,
    presentation,
    passages,
    passed,
    share,
    masteryGrowth(wholePercent, limit = 4) {
      const now = deps.progress.snapshot();
      return curriculum.lessons
        .map((lesson) => ({
          lesson,
          from: before.lessons.get(lesson.id)!.mastery,
          to: now.lessons.get(lesson.id)!.mastery,
        }))
        .filter(({ from, to }) => wholePercent(to) > wholePercent(from))
        .sort((a, b) => b.to - b.from - (a.to - a.from))
        .slice(0, limit);
    },
    loadStepContent(locales: readonly Locale[]): Promise<StepContent> {
      const lessonId = queue.current?.lesson?.id ?? '';
      const hasPassages = passages.length > 0;
      const locKey = [...new Set(locales)].sort().join(',');
      const cacheKey = `${lessonId}|${hasPassages ? '1' : '0'}|${locKey}`;
      return stepCache.get(cacheKey, async () => {
        const [explanations, passageTranslations] = await Promise.all([
          lessonId ? content.loadExplanations(lessonId, locales) : EMPTY_EXPLANATIONS,
          loadPassageTranslations(locales),
        ]);
        return { explanations, passageTranslations };
      });
    },
    loadPassageTranslations,
    localizeAnswer(attempt: QuestionAttempt, step: StepContent, locale: Locale): LocalizedAnswer | null {
      const active = step.explanations[locale];
      const result = attempt.localize(active?.content).result;
      if (!result) return null;
      const item = queue.current;
      const passageTranslation = item?.passage ? step.passageTranslations[locale]?.[item.passage.id] : undefined;
      return {
        result,
        passageTranslation,
        collapseTranslation: Boolean(passageTranslation && passageTranslation.length > LONG_TRANSLATION),
        whyLocale: active?.locale,
      };
    },
    answer(correct: boolean) {
      const item = queue.current;
      if (!item || queue.answered) return self;
      if (!queue.isRetry && !item.early?.length) {
        deps.progress.record({ type: 'answer', key: item.key, correct });
      }
      return makePracticeSession(mode, queue.record(correct), before, deps, stepCache);
    },
    advance() {
      if (queue.done) return self;
      deps.onStep?.();
      const next = queue.advance();
      if (next.done && mode.kind === 'lesson' && next.total > 0) {
        deps.progress.record({ type: 'quiz', lessonId: mode.lesson.id, share: next.firstTry / next.total });
      }
      return makePracticeSession(mode, next, before, deps, stepCache);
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
  return makePracticeSession(mode, createRetryQueue(items), before, deps, createAsyncCache<StepContent>());
}

// ---------------------------------------------------------------- Warm-Up session

export interface WarmUpEntry {
  readonly word: VocabWord;
  readonly item: Item<AskedChoice>;
}

export interface WarmUpSessionDeps {
  readonly progress: LearnerProgress;
  readonly locale: HelpLocale;
  readonly curriculum?: Curriculum;
  readonly onStep?: () => void;
  readonly rng?: Rng;
}

export interface WarmUpSession {
  readonly locale: HelpLocale;
  readonly queue: RetryQueue<WarmUpEntry>;
  answer(correct: boolean): WarmUpSession;
  advance(): WarmUpSession;
}

function makeWarmUpSession(
  locale: HelpLocale,
  queue: RetryQueue<WarmUpEntry>,
  deps: WarmUpSessionDeps,
): WarmUpSession {
  const self: WarmUpSession = {
    locale,
    queue,
    answer(correct: boolean) {
      const entry = queue.current;
      if (!entry || queue.answered) return self;
      if (!queue.isRetry) deps.progress.record({ type: 'word', wordId: entry.word.id, correct });
      return makeWarmUpSession(locale, queue.record(correct), deps);
    },
    advance() {
      if (queue.done) return self;
      deps.onStep?.();
      return makeWarmUpSession(locale, queue.advance(), deps);
    },
  };
  return self;
}

export function createWarmUpSession(words: readonly VocabWord[], deps: WarmUpSessionDeps): WarmUpSession {
  const { catalog } = deps.curriculum ?? appCurriculum;
  const entries: WarmUpEntry[] = catalog
    .shuffle(words, deps.rng)
    .map((word) => ({ word, item: catalog.wordItem(word, deps.locale) }));
  return makeWarmUpSession(deps.locale, createRetryQueue(entries), deps);
}
