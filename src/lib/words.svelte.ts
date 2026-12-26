import { SvelteMap } from 'svelte/reactivity';
import list from '../content/words.json';
import type { Lesson, Locale, VocabWord } from '../content/types';
import { shuffle, type Item, type Prompt } from './questions';
import { bare } from './text';

/** The words of the warm-ups, each under the first lesson that uses it. */
export const vocabulary = list as VocabWord[];

// ---------------------------------------------------------- finding words

const byForm = new Map(vocabulary.flatMap((w) => [w.text, ...(w.forms ?? [])].map((f) => [bare(f), w] as const)));

/** The word in the list that `text`, a word of a sentence, is a form of. */
export function findWord(text: string): VocabWord | undefined {
  const plain = bare(text);
  for (const prefix of ['', 'و', 'ال', 'وال', 'لل', 'بال'])
    if (plain.startsWith(prefix)) {
      const word = byForm.get(plain.slice(prefix.length));
      if (word) return word;
    }
  return undefined;
}

const hasWarmUp = (lesson: Lesson): boolean => vocabulary.some((w) => w.lesson === lesson.id);

/** Every Arabic word of a lesson's examples and questions. */
export function wordsIn(lesson: Lesson): string[] {
  const texts = lesson.questions.flatMap((q) =>
    q.type === 'choice' ? [q.prompt, q.sentence ?? '', q.correct, ...q.wrong] : q.type === 'find' ? [q.sentence] : [q.text],
  );
  return [...lesson.examples.flatMap((e) => e.words.map((w) => w.text)), ...texts.join(' ').split(/[^\u0621-\u0652]+/)];
}

// ----------------------------------------------------------- known words

/** By the last time it was first asked: `known` if right, `missed` if not. */
export type WordState = 'known' | 'missed';

/**
 * Not in IndexedDB: a new store there needs a new database version, which an
 * earlier version of the app could no longer open.
 */
const KEY = 'nahw-words';
const states = new SvelteMap<string, WordState>();

function fill(saved: unknown): void {
  if (typeof saved !== 'object' || saved === null) return;
  for (const [id, state] of Object.entries(saved)) if (state === 'known' || state === 'missed') states.set(id, state);
}

try {
  fill(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
} catch {
  // Storage is blocked or damaged: every word is new.
}

export const savedWords = (): Record<string, WordState> => Object.fromEntries(states);

function store(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(savedWords()));
  } catch {
    // Storage is blocked; known words last until the page closes.
  }
}

export function recordWord(word: VocabWord, right: boolean): void {
  states.set(word.id, right ? 'known' : 'missed');
  store();
}

export function clearWords(): void {
  states.clear();
  store();
}

export function restoreWords(saved: unknown): void {
  states.clear();
  fill(saved);
  store();
}

/** The learner knows this word of a sentence, so its translation can be hidden. */
export function isKnown(lesson: Lesson, text: string): boolean {
  const word = hasWarmUp(lesson) ? findWord(text) : undefined;
  return word !== undefined && states.get(word.id) === 'known';
}

// --------------------------------------------------------------- warm-up

/**
 * What the warm-up of a lesson asks: its new words, and words missed in an
 * earlier lesson that come back in this one, with meanings in `locale`. Nothing in
 * Arabic, which has no translations.
 */
export function wordsToAsk(lesson: Lesson, locale: Locale): VocabWord[] {
  if (locale === 'ar' || !hasWarmUp(lesson)) return [];
  const used = new Set(wordsIn(lesson).map(findWord));
  return vocabulary.filter((w) =>
    w.lesson === lesson.id ? states.get(w.id) !== 'known' : used.has(w) && states.get(w.id) === 'missed',
  );
}

/** "What does this word mean?", with the meanings of three words of its kind. */
export function wordQuestion(word: VocabWord, locale: Exclude<Locale, 'ar'>, prompt: Prompt): Item {
  const correct = word.meaning[locale];
  const others = vocabulary.filter((w) => w.kind === word.kind && w.meaning[locale] !== correct);
  const wrong = [...new Set(shuffle(others).map((w) => w.meaning[locale]))].slice(0, 3);
  return { key: `word/${word.id}`, question: { id: word.id, type: 'choice', prompt, sentence: word.text, correct, wrong } };
}
