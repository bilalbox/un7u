import type { Word } from '../content/types';
import { stateOf } from './irab';
import { bare } from './text';

/** 0 = every mark, 1 = word endings hidden, 2 = only shadda left. */
export type Fade = 0 | 1 | 2;

const VOWELS = /[\u064b-\u0650\u0652]/g;
const LAST_VOWEL = /[\u064b-\u0650\u0652]+(?=\u0651?[اى]?$)/;
/** Attached pronouns, longest first: the i'rab vowel stands before them. */
const PRONOUNS = ['هما', 'كما', 'هم', 'هن', 'ها', 'كم', 'كن', 'نا', 'ه', 'ك', 'ي'];

/** Splits off an attached pronoun, keeping its marks. */
function split(word: Word): [string, string] {
  if (/(الهاء|الكاف|الياء|«نا»): ضمير/.test(word.irab)) {
    const letters = bare(word.text);
    const suffix = PRONOUNS.find((p) => letters.endsWith(p) && letters.length > p.length + 1);
    if (suffix) {
      let left = suffix.length;
      let i = word.text.length;
      while (left > 0 && i > 0) if (bare(word.text[--i]!)) left--;
      return [word.text.slice(0, i), word.text.slice(i)];
    }
  }
  return [word.text, ''];
}

/** The word with the marks that give its i'rab away hidden. */
export function fadeWord(word: Word, level: Fade): string {
  if (level === 0) return word.text;
  // A passive verb is told from an active one by its vowels alone.
  if (level === 2 && !word.irab.includes('للمجهول')) return word.text.replace(VOWELS, '');
  const inflected = stateOf(word.irab) && !/^(ضمير|اسم (إشارة|موصول|شرط))/.test(word.irab);
  if (!inflected) return word.text;
  const [stem, pronoun] = split(word);
  // The vowel of ـه follows the case ending, so it goes too.
  return stem.replace(LAST_VOWEL, '') + pronoun.replace(/^ه[\u064e-\u0650]/, 'ه');
}

/** Marks shown for a question that has reached `box` in the review schedule. */
export const fadeFor = (box: number): Fade => (box >= 3 ? 2 : box >= 1 ? 1 : 0);
