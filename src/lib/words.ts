/**
 * Stateless Warm-Up vocabulary lookup and selection rules (plain TypeScript).
 * Persisted WordState lives in Learner Progress, not here.
 */
import list from '../content/words.json';
import type { Lesson, Locale, VocabWord } from '../content/types';
import { catalog } from './catalog';
import type { WordState } from './storage';
import { bare } from './text';

/** The words of the warm-ups, each under the first lesson that uses it. */
export const vocabulary = list as VocabWord[];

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

const hasWarmUp = (lesson: Lesson): boolean => vocabulary.some((w) => w.lesson === lesson.id);

/** Every Arabic word of a lesson's examples and questions. */
export const wordsIn = (lesson: Lesson): readonly string[] => catalog.arabicWords(lesson);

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
): VocabWord[] {
  if (locale === 'ar' || !hasWarmUp(lesson)) return [];
  const used = new Set(wordsIn(lesson).map(findWord));
  return vocabulary.filter((w) =>
    w.lesson === lesson.id ? wordStates.get(w.id) !== 'known' : used.has(w) && wordStates.get(w.id) === 'missed',
  );
}
