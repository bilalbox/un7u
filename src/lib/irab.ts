export type State = 'raf' | 'nasb' | 'khafd' | 'jazm';

const SIGNS: [State, RegExp][] = [
  ['raf', /مرفوع|في محل رفع/],
  ['nasb', /منصوب|في محل نصب/],
  ['khafd', /مخفوض|في محل خفض/],
  ['jazm', /مجزوم/],
];

/**
 * The i'rab state a word is coloured with, read from its written i'rab: the
 * first state it names. Verbs in the past or imperative are built (مبني), so a
 * pronoun attached to them does not colour the word.
 */
export function stateOf(irab: string): State | null {
  if (/^فعل (ماضٍ|أمر)/.test(irab)) return null;
  let best: State | null = null;
  let at = Infinity;
  for (const [state, pattern] of SIGNS) {
    const i = irab.search(pattern);
    if (i >= 0 && i < at) {
      best = state;
      at = i;
    }
  }
  return best;
}
