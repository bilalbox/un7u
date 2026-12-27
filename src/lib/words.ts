/**
 * Stateless Warm-Up vocabulary lookup, selection rules, and single-pass
 * vocabulary overview (plain TypeScript). Persisted WordState lives in Learner Progress.
 */
import type { Lesson, Locale, VocabWord } from '../content/types';
import { appCurriculum, type Curriculum } from './curriculum';
import type { HelpLocale } from './display';
import type { LessonProgress } from './progress';
import type { WordState } from './storage';
import { bare } from './text';

/** The words of the warm-ups, each under the first lesson that uses it. */
export const vocabulary: readonly VocabWord[] = appCurriculum.vocabulary;

const byForm = new Map(vocabulary.flatMap((w) => [w.text, ...(w.forms ?? [])].map((f) => [bare(f), w] as const)));

/** The word in the list that `text`, a word of a sentence, is a form of. */
export function findWord(text: string): VocabWord | undefined {
  const plain = bare(text);
  for (const prefix of ['', 'و', 'ال', 'وال', 'لل', 'بال']) {
    if (plain.startsWith(prefix)) {
      const word = byForm.get(plain.slice(prefix.length));
      if (word) return word;
    }
  }
  return undefined;
}

const hasWarmUp = (lesson: Lesson, list: readonly VocabWord[] = vocabulary): boolean =>
  list.some((w) => w.lesson === lesson.id);

/** Every Arabic word of a lesson's examples and questions. */
export const wordsIn = (lesson: Lesson, curriculum: Pick<Curriculum, 'catalog'> = appCurriculum): readonly string[] =>
  curriculum.catalog.arabicWords(lesson);

/** The learner knows this word of a sentence, so its translation can be hidden. */
export function isKnown(
  lesson: Lesson,
  text: string,
  wordStates: ReadonlyMap<string, WordState>,
): boolean {
  const word = hasWarmUp(lesson) ? findWord(text) : undefined;
  return word !== undefined && wordStates.get(word.id) === 'known';
}

/**
 * What the warm-up of a lesson asks: its new words, and words missed in an
 * earlier lesson that come back in this one, with meanings in `locale`. Nothing in
 * Arabic, which has no translations.
 */
export function wordsToAsk(
  lesson: Lesson,
  locale: Locale,
  wordStates: ReadonlyMap<string, WordState>,
  curriculum: Pick<Curriculum, 'vocabulary' | 'catalog'> = appCurriculum,
): VocabWord[] {
  if (locale === 'ar' || !hasWarmUp(lesson, curriculum.vocabulary)) return [];
  const used = new Set(wordsIn(lesson, curriculum).map(findWord));
  return curriculum.vocabulary.filter((w) =>
    w.lesson === lesson.id ? wordStates.get(w.id) !== 'known' : used.has(w) && wordStates.get(w.id) === 'missed',
  );
}

export type WordFilter = 'all' | 'missed' | 'unseen' | 'known';

export const REVIEW_WORD_LIMIT = 12;

export interface VocabularyCounts {
  readonly missed: number;
  readonly unseen: number;
  readonly known: number;
  readonly all: number;
}

export interface VocabularyOverview {
  /** Active non-Arabic meaning language, or `null` in Arabic-only mode. */
  readonly locale: HelpLocale | null;
  /** True when a non-Arabic meaning language is active and at least one word is in the learner's pool. */
  readonly available: boolean;
  readonly pool: readonly VocabWord[];
  readonly counts: VocabularyCounts;
  readonly defaultFilter: WordFilter;
  readonly reviewBatch: readonly VocabWord[];
  wordsFor(filter: WordFilter): readonly VocabWord[];
}

/** Words in the learner's active pool: from visited lessons or already recorded. */
export function scopedVocabulary(
  lessonStates: ReadonlyMap<string, Pick<LessonProgress, 'visited'>>,
  wordStates: ReadonlyMap<string, WordState>,
  list: readonly VocabWord[] = vocabulary,
): VocabWord[] {
  return list.filter((w) => lessonStates.get(w.lesson)?.visited || wordStates.has(w.id));
}

/** Filters `pool` by persisted WordState (`'missed' | 'known' | undefined`). */
export function filterWords(
  pool: readonly VocabWord[],
  wordStates: ReadonlyMap<string, WordState>,
  filter: WordFilter,
): VocabWord[] {
  switch (filter) {
    case 'all':
      return [...pool];
    case 'missed':
      return pool.filter((w) => wordStates.get(w.id) === 'missed');
    case 'unseen':
      return pool.filter((w) => !wordStates.has(w.id));
    case 'known':
      return pool.filter((w) => wordStates.get(w.id) === 'known');
  }
}

/**
 * Selects up to `limit` (default 12) words to review: missed words first, then
 * unseen words, preserving curriculum order before `createWarmUpSession` shuffles them.
 */
export function wordsToReview(
  locale: Locale,
  lessonStates: ReadonlyMap<string, Pick<LessonProgress, 'visited'>>,
  wordStates: ReadonlyMap<string, WordState>,
  options: { readonly filter?: Exclude<WordFilter, 'all'>; readonly limit?: number } = {},
): VocabWord[] {
  if (locale === 'ar') return [];
  const pool = scopedVocabulary(lessonStates, wordStates);
  const limit = options.limit ?? REVIEW_WORD_LIMIT;
  if (options.filter) {
    return filterWords(pool, wordStates, options.filter).slice(0, limit);
  }
  return [...filterWords(pool, wordStates, 'missed'), ...filterWords(pool, wordStates, 'unseen')].slice(0, limit);
}

/**
 * Single-pass Vocabulary overview shared by Home and Words screens:
 * computes visibility, bucket counts, default filter, and the due review batch once.
 */
export function vocabularyOverview(
  locale: Locale,
  lessonStates: ReadonlyMap<string, Pick<LessonProgress, 'visited'>>,
  wordStates: ReadonlyMap<string, WordState>,
  list: readonly VocabWord[] = vocabulary,
): VocabularyOverview {
  const helpLang: HelpLocale | null = locale === 'ar' ? null : locale;
  const pool = scopedVocabulary(lessonStates, wordStates, list);
  const missed: VocabWord[] = [];
  const unseen: VocabWord[] = [];
  const known: VocabWord[] = [];

  for (const w of pool) {
    const state = wordStates.get(w.id);
    if (state === 'missed') missed.push(w);
    else if (state === 'known') known.push(w);
    else unseen.push(w);
  }

  const defaultFilter: WordFilter = missed.length > 0 ? 'missed' : unseen.length > 0 ? 'unseen' : 'all';
  const reviewBatch = helpLang ? [...missed, ...unseen].slice(0, REVIEW_WORD_LIMIT) : [];

  return {
    locale: helpLang,
    available: helpLang !== null && pool.length > 0,
    pool,
    counts: {
      missed: missed.length,
      unseen: unseen.length,
      known: known.length,
      all: pool.length,
    },
    defaultFilter,
    reviewBatch,
    wordsFor(filter: WordFilter) {
      switch (filter) {
        case 'all':
          return pool;
        case 'missed':
          return missed;
        case 'unseen':
          return unseen;
        case 'known':
          return known;
      }
    },
  };
}
