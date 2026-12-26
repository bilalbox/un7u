import { SvelteMap } from 'svelte/reactivity';
import { drills, getLesson, lessons } from '../content';
import type { Collection, DrillWord, Example, Lesson, Passage } from '../content/types';
import { clearAll, readAll, write } from './db';
import { drillItem, drillKey } from './drills';
import { askedIn } from './examples.svelte';
import { fadeFor, type Fade } from './harakat';
import { authored, derived, findItem, lessonQuiz, shuffle, spread, type Item } from './questions';
import { MASTERED, grade, type QuestionRecord } from './schedule';
import { settings } from './settings.svelte';
import { clearWords, restoreWords, savedWords, type WordState } from './words.svelte';

export interface LessonRecord {
  key: string;
  /** Best share of questions right at the first try, 0 to 1. */
  best: number;
  /** Step to resume the lesson from. */
  step: number;
  updated: number;
}

/** Share of right answers that completes a lesson. */
export const PASS = 0.8;
const REVIEW_SIZE = 15;

const questions = new SvelteMap<string, QuestionRecord>();
const visited = new SvelteMap<string, LessonRecord>();

export async function loadProgress(): Promise<void> {
  try {
    for (const r of await readAll<QuestionRecord>('questions')) questions.set(r.key, r);
    for (const r of await readAll<LessonRecord>('lessons')) visited.set(r.key, r);
  } catch (error) {
    console.warn('Progress could not be read', error);
  }
}

const save = (store: 'questions' | 'lessons', value: object) =>
  write(store, value).catch((error) => console.warn('Progress could not be saved', error));

// --------------------------------------------------------------- lessons

export type Status = 'new' | 'started' | 'done' | 'mastered';

export function statusOf(lesson: Lesson): Status {
  const record = visited.get(lesson.id);
  if (!record) return 'new';
  if (record.best < PASS) return 'started';
  return masteryOf(lesson) >= 1 ? 'mastered' : 'done';
}

/** Passage words to know for full marks, or more of them known less well. */
const ENOUGH_WORDS = 20;

/** Keys of the passage words that need each lesson, by lesson id. */
const passageWords = new Map<string, string[]>();
for (const passage of Object.values(drills).flat())
  passage.words.forEach((w, n) => {
    if (!w.role) return;
    for (const id of w.needs!) passageWords.set(id, [...(passageWords.get(id) ?? []), drillKey(passage, n)]);
  });

/** 0 to 1: a third for each step up to the one that counts as mastered. */
const strength = (key: string): number => Math.min(questions.get(key)?.box ?? 0, MASTERED) / MASTERED;
const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);

/**
 * How well a lesson is known, 0 to 1. Half comes from its written questions and
 * half from the words of the drill passages that need it, where there are any.
 */
export function masteryOf(lesson: Lesson): number {
  const written = authored(lesson).map((i) => strength(i.key));
  const own = sum(written) / written.length;
  const words = passageWords.get(lesson.id);
  if (!words) return own;
  // Every word adds to it, so practising new words always shows until it is full.
  const practice = Math.min(1, sum(words.map(strength)) / Math.min(ENOUGH_WORDS, words.length));
  return (own + practice) / 2;
}

export const meanMastery = (list: Lesson[]): number => sum(list.map(masteryOf)) / list.length;

/** Mastery of every lesson by id, to compare before and after a session. */
export const masteries = (): Map<string, number> => new Map(lessons.map((l) => [l.id, masteryOf(l)]));

export const recordOf = (id: string): LessonRecord | undefined => visited.get(id);

function touch(id: string, change: Partial<LessonRecord>): void {
  const old = visited.get(id) ?? { key: id, best: 0, step: 0, updated: 0 };
  const next = { ...old, ...change, updated: Date.now() };
  visited.set(id, next);
  void save('lessons', next);
}

export const saveStep = (id: string, step: number): void => touch(id, { step });

export function saveQuiz(id: string, share: number): void {
  touch(id, { best: Math.max(visited.get(id)?.best ?? 0, share), step: 0 });
  // Ask the browser not to evict progress; it may decline silently.
  void navigator.storage?.persist?.().catch(() => {});
}

/**
 * The lesson to continue: the last one opened if it is unfinished, else the
 * next unfinished one after it, else the first unfinished one.
 */
export function currentLesson(): Lesson {
  const open = (l: Lesson) => (visited.get(l.id)?.best ?? 0) < PASS;
  const last = [...visited.values()].sort((a, b) => b.updated - a.updated)[0];
  const from = last ? lessons.findIndex((l) => l.id === last.key) : -1;
  return lessons.slice(Math.max(0, from)).find(open) ?? lessons.find(open) ?? lessons[0]!;
}

// ------------------------------------------------------------- questions

export function answer(item: Item, correct: boolean): void {
  // What was not taught yet neither comes back in review nor counts towards mastery.
  if (item.early?.length) return;
  const next = grade(questions.get(item.key), item.key, correct, Date.now());
  questions.set(item.key, next);
  void save('questions', next);
}

/** A lesson question saved by an earlier version that is no longer asked. */
function isRetired(key: string): boolean {
  const [id, question] = key.split('/');
  if (id === 'drill') return false;
  const lesson = getLesson(id!);
  if (!lesson) return true;
  // Ids of written questions start with "q"; the others are built from examples: in early lessons only the roles.
  return ((!!lesson.early && !question!.endsWith('-roles')) || question!.startsWith('q')) && !lesson.questions.some((q) => q.id === question);
}

const dueRecords = () => {
  const now = Date.now();
  return [...questions.values()]
    .filter((r) => r.due <= now && !isRetired(r.key))
    .sort((a, b) => a.due - b.due);
};

export const dueCount = (): number => dueRecords().length;

/** How many vowel marks a question still shows: fewer the better it is known. */
const levelOf = (key: string): Fade =>
  settings.harakat === 'full' ? 0 : fadeFor(questions.get(key)?.box ?? 0);

export const quizOf = (lesson: Lesson): Item[] => lessonQuiz(lesson, levelOf);

export function reviewQuiz(): Item[] {
  return spread(
    dueRecords()
      .slice(0, REVIEW_SIZE)
      .map((r) => findDrill(r.key) ?? findItem(r.key, getLesson, levelOf))
      .filter((i): i is Item => i !== undefined),
  );
}

// ------------------------------------------------- practice from examples

const PRACTICE_SIZE = 10;

/** Lessons still to complete before the search may show the i'rab of an example, which their quiz asks about. */
export const closedBy = (key: string): Lesson | undefined => askedIn.get(key)?.find((l) => !isDone(l.id));

/** An example can be practised once its lesson was opened, unless a quiz still to come asks about it. */
export const canPractise = (lesson: Lesson, example: Example): boolean =>
  visited.has(lesson.id) && !closedBy(`${lesson.id}/${example.id}`);

/**
 * One question from each example, on the whole sentence where there is one: due
 * ones first, then new ones. `keys` are the examples found by a search; without
 * them it takes from all opened lessons.
 */
export function practiceQuiz(keys: string[] | null): Item[] {
  const now = Date.now();
  const rank = (i: Item) => {
    const r = questions.get(i.key);
    return !r ? 1 : r.due <= now ? 0 : 2;
  };
  const wanted = keys && new Set(keys);
  const picked = lessons.flatMap((lesson) => {
    const items = derived(lesson, levelOf);
    return lesson.examples
      .filter((e) => canPractise(lesson, e) && (!wanted || wanted.has(`${lesson.id}/${e.id}`)))
      .flatMap((e) => {
        const own = shuffle(items.filter((i) => i.key.startsWith(`${lesson.id}/${e.id}-`)));
        const whole = own.filter((i) => i.question.type === 'label');
        const best = (whole.length ? whole : own).sort((a, b) => rank(a) - rank(b))[0];
        return best ? [best] : [];
      });
  });
  return spread(shuffle(picked).sort((a, b) => rank(a) - rank(b)).slice(0, PRACTICE_SIZE));
}

// --------------------------------------------------------------- drills

const isDone = (id: string): boolean => (visited.get(id)?.best ?? 0) >= PASS;

/** A word is asked once the lessons behind its i'rab are complete. */
const isOpen = (w: DrillWord): boolean => w.role !== undefined && w.needs!.every(isDone);

/** The lessons still to complete before a word's i'rab can be understood. */
export const missingFor = (w: DrillWord): Lesson[] => (w.needs ?? []).filter((id) => !isDone(id)).map((id) => getLesson(id)!);

const DRILL_SIZE = 10;
/** Words asked in a row about one passage. */
const PER_PASSAGE = 4;

function makeDrill(collection: Collection, passage: Passage, n: number, seen?: number): Item {
  const key = drillKey(passage, n);
  return drillItem(collection, passage, n, {
    seen: seen ?? questions.get(key)?.seen ?? 0,
    level: levelOf(key),
    known: knownRoles(),
  });
}

function knownRoles(): Set<string> {
  const roles = new Set<string>();
  for (const list of Object.values(drills))
    for (const p of list) for (const w of p.words) if (isOpen(w)) roles.add(w.role!);
  return roles;
}

function findDrill(key: string): Item | undefined {
  const [kind, id, n] = key.split('/');
  if (kind !== 'drill') return undefined;
  for (const [collection, list] of Object.entries(drills) as [Collection, Passage[]][]) {
    const passage = list.find((p) => p.id === id);
    if (passage?.words[Number(n)]?.role) return makeDrill(collection, passage, Number(n));
  }
  return undefined;
}

/**
 * About ten words, passage by passage: words due for review first, then new
 * ones, then (when nothing else is left) words already known.
 */
export function drillQuiz(collection: Collection): Item[] {
  const now = Date.now();
  const rank = (p: Passage, n: number) => {
    const r = questions.get(drillKey(p, n));
    return !r ? 1 : r.due <= now ? 0 : 2;
  };
  const candidates = shuffle(drills[collection])
    .map((passage) => {
      const open = passage.words.flatMap((w, n) => (isOpen(w) ? [n] : []));
      const best = Math.min(...open.map((n) => rank(passage, n)));
      const words = open.filter((n) => rank(passage, n) === best);
      return { passage, best, words: shuffle(words).slice(0, PER_PASSAGE).sort((a, b) => a - b) };
    })
    .filter((c) => c.words.length > 0)
    // Among equals, passages with more to ask come first.
    .sort((a, b) => a.best - b.best || b.words.length - a.words.length);

  const items: Item[] = [];
  for (const { passage, words } of candidates) {
    if (items.length && items.length + words.length > DRILL_SIZE) continue;
    items.push(...words.map((n) => makeDrill(collection, passage, n)));
    if (items.length >= DRILL_SIZE) break;
  }
  return items;
}

/**
 * About ten words of any passages, covered by the lessons so far or not: from one
 * collection, or from the passages found by a search (all of them without `ids`).
 */
export function freeDrill(from: Collection | 'found', ids: string[] | null = null): Item[] {
  const wanted = from === 'found' && ids ? new Set(ids) : null;
  const pool = (Object.entries(drills) as [Collection, Passage[]][])
    .filter(([collection]) => from === 'found' || from === collection)
    .flatMap(([collection, list]) => list.map((passage) => ({ collection, passage })))
    .filter(({ passage }) => !wanted || wanted.has(passage.id));
  const items: Item[] = [];
  for (const { collection, passage } of shuffle(pool)) {
    if (items.length >= DRILL_SIZE) break;
    const asked = passage.words.flatMap((w, n) => (w.role ? [n] : []));
    const some = shuffle(asked).slice(0, Math.min(PER_PASSAGE, DRILL_SIZE - items.length)).sort((a, b) => a - b);
    for (const n of some) {
      const early = missingFor(passage.words[n]!);
      // Nothing is saved for these, so the kind of question changes by chance.
      items.push(early.length ? { ...makeDrill(collection, passage, n, Math.floor(Math.random() * 4)), early } : makeDrill(collection, passage, n));
    }
  }
  return items;
}

export interface DrillStatus {
  /** Words that can be asked now. */
  open: number;
  total: number;
  /** Open words answered right at least once and not missed since. */
  known: number;
}

export function drillStatus(collection: Collection): DrillStatus {
  const s = { open: 0, total: 0, known: 0 };
  for (const p of drills[collection])
    p.words.forEach((w, n) => {
      if (!w.role) return;
      s.total++;
      if (!isOpen(w)) return;
      s.open++;
      if ((questions.get(drillKey(p, n))?.box ?? 0) > 0) s.known++;
    });
  return s;
}

/** The fewest lessons that open more words, and how many words they open. */
export function nextUnlock(): { lessons: Lesson[]; words: number } | null {
  const sets = new Map<string, number>();
  for (const list of Object.values(drills))
    for (const p of list)
      for (const w of p.words) {
        const missing = w.needs?.filter((id) => !isDone(id)) ?? [];
        if (missing.length) sets.set(missing.join(' '), (sets.get(missing.join(' ')) ?? 0) + 1);
      }
  const order = (ids: string[]) => Math.max(...ids.map((id) => lessons.findIndex((l) => l.id === id)));
  const best = [...sets].map(([k, words]) => ({ ids: k.split(' '), words }))
    .sort((a, b) => a.ids.length - b.ids.length || order(a.ids) - order(b.ids))[0];
  return best ? { lessons: best.ids.map((id) => getLesson(id)!), words: best.words } : null;
}

// ---------------------------------------------------- backup and reset

interface Backup {
  app: 'nahw';
  version: 1;
  questions: QuestionRecord[];
  lessons: LessonRecord[];
  /** Left out of copies made before the word warm-up. */
  words?: Record<string, WordState>;
}

export const exportProgress = (): string =>
  JSON.stringify({
    app: 'nahw',
    version: 1,
    questions: [...questions.values()],
    lessons: [...visited.values()],
    words: savedWords(),
  } satisfies Backup);

export async function importProgress(json: string): Promise<boolean> {
  let data: Partial<Backup>;
  try {
    data = JSON.parse(json) as Partial<Backup>;
  } catch {
    return false;
  }
  if (data?.app !== 'nahw' || !Array.isArray(data.questions) || !Array.isArray(data.lessons)) {
    return false;
  }
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const qs = data.questions.filter((r) => typeof r?.key === 'string' && [r.box, r.due, r.seen, r.right].every(num));
  const ls = data.lessons.filter((r) => typeof r?.key === 'string' && [r.best, r.step, r.updated].every(num));
  await resetProgress();
  for (const r of qs) questions.set(r.key, r);
  for (const r of ls) visited.set(r.key, r);
  restoreWords(data.words);
  await Promise.all([write('questions', ...qs), write('lessons', ...ls)]);
  return true;
}

export async function resetProgress(): Promise<void> {
  questions.clear();
  visited.clear();
  clearWords();
  await clearAll();
}
