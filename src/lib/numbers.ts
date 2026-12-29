/**
 * Deep Arabic Numbers & Counting module (`العدد والمعدود`).
 * Plain TypeScript, zero Svelte runes, zero DOM:
 * - Deterministic generator `composeNumber()` covering 0–999,999, cardinal,
 *   `سَنَة` / `عَام` years, ordinals, and descending/ascending reading orders
 * - Immutable `NumberBuildAttempt` (Tap Build) and `NumberAuditAttempt` (Spot Error)
 * - Alternating `createNumberSession()` with retry queue, Leitner ranking, and
 *   `quiz` completion for Lesson `adad` (`52-adad`) over IndexedDB v1 `questions`
 *
 * All genitive terms use Kufan `خفض` (never `جر`).
 */
import type { LearnerProgress } from './progress';
import { PASS } from './progress';
import { shuffle } from './question/markup';
import type { Rng } from './question/types';
import { createRetryQueue, type RetryQueue } from './session';

export type CaseState = 'raf' | 'nasb' | 'khafd';
export type Gender = 'm' | 'f';
export type NumberMode = 'cardinal' | 'year-sana' | 'year-aam' | 'ordinal';
export type ReadingOrder = 'descending' | 'ascending';
export type Polarity = 'agree' | 'oppose' | 'neutral' | 'chameleon-agree' | 'chameleon-oppose' | 'noun';
export type NumberQuestionKind = 'build' | 'audit';
export type NumberSessionMode = 'drill' | 'free' | 'quiz';

export interface CountedNoun {
  readonly id: string;
  readonly gender: Gender;
  readonly label: string;
  readonly singular: Record<CaseState, string>;
  readonly dual: Record<CaseState, string>;
  readonly plural: Record<CaseState, string>;
  readonly gloss: { readonly en: string; readonly id: string };
  readonly pluralGloss: { readonly en: string; readonly id: string };
  /** True when the plural surface looks opposite to singular gender (e.g. أَيَّام, جُنَيْهَات). */
  readonly trap?: boolean;
}

export interface NumberToken {
  readonly id: string;
  readonly text: string;
  readonly role: string;
  readonly state: CaseState;
  readonly built: boolean;
  readonly polarity: Polarity;
  readonly governsNoun: boolean;
  readonly irab: string;
  readonly contrasts: readonly string[];
}

export interface NumberSpec {
  readonly value: number;
  readonly noun: CountedNoun;
  readonly state: CaseState;
  readonly mode: NumberMode;
  readonly order: ReadingOrder;
}

export interface ComposedNumber {
  readonly spec: NumberSpec;
  readonly prefix: string | null;
  readonly tokens: readonly NumberToken[];
  readonly fullText: string;
  readonly ruleKey:
    | 'zero'
    | 'oneTwo'
    | 'threeTen'
    | 'elevenNinetyNine'
    | 'hundredPlus'
    | 'thousandTail'
    | 'ascendingHundredPlus'
    | 'yearSana'
    | 'yearAam'
    | 'ordinalSmall'
    | 'ordinalCompound'
    | 'ordinalConj';
}

export interface NumberDrillPreset {
  /** Stable key suffix persisted as `num/<id>`. Never renumber. */
  readonly id: string;
  readonly spec: NumberSpec;
}

export interface NumberBuildAttempt {
  readonly kind: 'build';
  readonly key: string;
  readonly spec: NumberSpec;
  readonly composed: ComposedNumber;
  readonly slotPos: number;
  readonly choices: readonly string[];
  readonly missed: boolean;
  readonly finished: boolean;
  readonly inspectIndex: number;
  pick(value: string): { readonly next: NumberBuildAttempt; readonly hit: boolean };
  inspect(index: number): NumberBuildAttempt;
}

export interface NumberAuditTokenView {
  readonly id: string;
  readonly shown: string;
  readonly right: string;
  readonly wrong: boolean;
  readonly hit: boolean;
  readonly dim: boolean;
  readonly irab: string;
}

export interface NumberAuditAttempt {
  readonly kind: 'audit';
  readonly key: string;
  readonly spec: NumberSpec;
  readonly composed: ComposedNumber;
  readonly tokens: readonly NumberAuditTokenView[];
  readonly errorCount: number;
  readonly missed: boolean;
  readonly resolved: boolean;
  readonly wrongAllRight: boolean;
  tapToken(index: number): { readonly next: NumberAuditAttempt; readonly hit: boolean };
  tapAllRight(): { readonly next: NumberAuditAttempt; readonly hit: boolean; readonly autoAdvance?: boolean };
}

export type NumberAttempt = NumberBuildAttempt | NumberAuditAttempt;

export interface NumberQueueEntry {
  readonly preset: NumberDrillPreset;
  readonly kind: NumberQuestionKind;
  readonly seed: number;
}

export interface NumberSession {
  readonly mode: NumberSessionMode;
  readonly queue: RetryQueue<NumberQueueEntry>;
  readonly currentAttempt: NumberAttempt | null;
  readonly passed: boolean;
  readonly share: number;
  commitAttempt(attempt: NumberAttempt): NumberSession;
  advance(): NumberSession;
  restart(): NumberSession;
}

export interface NumberOverview {
  readonly unlocked: boolean;
  readonly answered: number;
  readonly total: number;
}

// ---------------------------------------------------------------- curated noun deck

export const NUMBER_NOUNS: readonly CountedNoun[] = [
  {
    id: 'cat',
    gender: 'f',
    label: 'قِطَّة',
    singular: { raf: 'قِطَّةٌ', nasb: 'قِطَّةً', khafd: 'قِطَّةٍ' },
    dual: { raf: 'قِطَّتَانِ', nasb: 'قِطَّتَيْنِ', khafd: 'قِطَّتَيْنِ' },
    plural: { raf: 'قِطَطٌ', nasb: 'قِطَطًا', khafd: 'قِطَطٍ' },
    gloss: { en: 'cat', id: 'kucing' },
    pluralGloss: { en: 'cats', id: 'kucing' },
  },
  {
    id: 'book',
    gender: 'm',
    label: 'كِتَاب',
    singular: { raf: 'كِتَابٌ', nasb: 'كِتَابًا', khafd: 'كِتَابٍ' },
    dual: { raf: 'كِتَابَانِ', nasb: 'كِتَابَيْنِ', khafd: 'كِتَابَيْنِ' },
    plural: { raf: 'كُتُبٌ', nasb: 'كُتُبًا', khafd: 'كُتُبٍ' },
    gloss: { en: 'book', id: 'buku' },
    pluralGloss: { en: 'books', id: 'buku' },
  },
  {
    id: 'day',
    gender: 'm',
    label: 'يَوْم',
    singular: { raf: 'يَوْمٌ', nasb: 'يَوْمًا', khafd: 'يَوْمٍ' },
    dual: { raf: 'يَوْمَانِ', nasb: 'يَوْمَيْنِ', khafd: 'يَوْمَيْنِ' },
    plural: { raf: 'أَيَّامٌ', nasb: 'أَيَّامًا', khafd: 'أَيَّامٍ' },
    gloss: { en: 'day', id: 'hari' },
    pluralGloss: { en: 'days', id: 'hari' },
    trap: true,
  },
  {
    id: 'night',
    gender: 'f',
    label: 'لَيْلَة',
    singular: { raf: 'لَيْلَةٌ', nasb: 'لَيْلَةً', khafd: 'لَيْلَةٍ' },
    dual: { raf: 'لَيْلَتَانِ', nasb: 'لَيْلَتَيْنِ', khafd: 'لَيْلَتَيْنِ' },
    plural: { raf: 'لَيَالٍ', nasb: 'لَيَالِيَ', khafd: 'لَيَالٍ' },
    gloss: { en: 'night', id: 'malam' },
    pluralGloss: { en: 'nights', id: 'malam' },
    trap: true,
  },
  {
    id: 'pound',
    gender: 'm',
    label: 'جُنَيْه',
    singular: { raf: 'جُنَيْهٌ', nasb: 'جُنَيْهًا', khafd: 'جُنَيْهٍ' },
    dual: { raf: 'جُنَيْهَانِ', nasb: 'جُنَيْهَيْنِ', khafd: 'جُنَيْهَيْنِ' },
    plural: { raf: 'جُنَيْهَاتٌ', nasb: 'جُنَيْهَاتٍ', khafd: 'جُنَيْهَاتٍ' },
    gloss: { en: 'pound', id: 'paun' },
    pluralGloss: { en: 'pounds', id: 'paun' },
    trap: true,
  },
  {
    id: 'dirham',
    gender: 'm',
    label: 'دِرْهَم',
    singular: { raf: 'دِرْهَمٌ', nasb: 'دِرْهَمًا', khafd: 'دِرْهَمٍ' },
    dual: { raf: 'دِرْهَمَانِ', nasb: 'دِرْهَمَيْنِ', khafd: 'دِرْهَمَيْنِ' },
    plural: { raf: 'دَرَاهِمُ', nasb: 'دَرَاهِمَ', khafd: 'دَرَاهِمَ' },
    gloss: { en: 'dirham', id: 'dirham' },
    pluralGloss: { en: 'dirhams', id: 'dirham' },
  },
];

export const QUICK_NUMBERS = [1, 2, 3, 8, 10, 12, 17, 23, 300, 1417, 2026] as const;
export const NUMBERS_LESSON_ID = 'adad';
const SESSION_SIZE = 10;

// ---------------------------------------------------------------- internals

const STATE_AR: Record<CaseState, string> = { raf: 'مرفوع', nasb: 'منصوب', khafd: 'مخفوض' };
const PLACE_AR: Record<CaseState, string> = { raf: 'رفع', nasb: 'نصب', khafd: 'خفض' };
const MARK_AR: Record<CaseState, string> = {
  raf: 'الضمة الظاهرة',
  nasb: 'الفتحة الظاهرة',
  khafd: 'الكسرة الظاهرة',
};
const MARK_END: Record<CaseState, string> = { raf: 'ُ', nasb: 'َ', khafd: 'ِ' };
const TANWIN_END: Record<CaseState, string> = { raf: 'ٌ', nasb: 'ًا', khafd: 'ٍ' };

const UNIT_STEM_M: Readonly<Record<number, string>> = {
  3: 'ثَلَاث',
  4: 'أَرْبَع',
  5: 'خَمْس',
  6: 'سِتّ',
  7: 'سَبْع',
  9: 'تِسْع',
};
const UNIT_STEM_F: Readonly<Record<number, string>> = {
  3: 'ثَلَاثَة',
  4: 'أَرْبَعَة',
  5: 'خَمْسَة',
  6: 'سِتَّة',
  7: 'سَبْعَة',
  8: 'ثَمَانِيَة',
  9: 'تِسْعَة',
};
const TENS_STEM: Readonly<Record<number, string>> = {
  2: 'عِشْر',
  3: 'ثَلَاث',
  4: 'أَرْبَع',
  5: 'خَمْس',
  6: 'سِتّ',
  7: 'سَبْع',
  8: 'ثَمَان',
  9: 'تِسْع',
};
const ORDINAL_STEM_M: Readonly<Record<number, string>> = {
  1: 'الأَوَّل',
  2: 'الثَّانِي',
  3: 'الثَّالِث',
  4: 'الرَّابِع',
  5: 'الخَامِس',
  6: 'السَّادِس',
  7: 'السَّابِع',
  8: 'الثَّامِن',
  9: 'التَّاسِع',
  10: 'العَاشِر',
};
const ORDINAL_STEM_F: Readonly<Record<number, string>> = {
  1: 'الأُولَى',
  2: 'الثَّانِيَة',
  3: 'الثَّالِثَة',
  4: 'الرَّابِعَة',
  5: 'الخَامِسَة',
  6: 'السَّادِسَة',
  7: 'السَّابِعَة',
  8: 'الثَّامِنَة',
  9: 'التَّاسِعَة',
  10: 'العَاشِرَة',
};
const TEEN_ORD_M: Readonly<Record<number, string>> = {
  1: 'الحَادِيَ',
  2: 'الثَّانِيَ',
  3: 'الثَّالِثَ',
  4: 'الرَّابِعَ',
  5: 'الخَامِسَ',
  6: 'السَّادِسَ',
  7: 'السَّابِعَ',
  8: 'الثَّامِنَ',
  9: 'التَّاسِعَ',
};
const TEEN_ORD_F: Readonly<Record<number, string>> = {
  1: 'الحَادِيَةَ',
  2: 'الثَّانِيَةَ',
  3: 'الثَّالِثَةَ',
  4: 'الرَّابِعَةَ',
  5: 'الخَامِسَةَ',
  6: 'السَّادِسَةَ',
  7: 'السَّابِعَةَ',
  8: 'الثَّامِنَةَ',
  9: 'التَّاسِعَةَ',
};

const flip = (g: Gender): Gender => (g === 'm' ? 'f' : 'm');
const withWa = (text: string): string => `وَ${text}`;
const otherState = (s: CaseState): CaseState => (s === 'raf' ? 'nasb' : 'raf');
const tenWord = (g: Gender): string => (g === 'm' ? 'عَشَرَ' : 'عَشْرَةَ');
const tensWord = (t: number, state: CaseState): string => `${TENS_STEM[t]!}${state === 'raf' ? 'ُونَ' : 'ِينَ'}`;

function unitForm(n: number, formGender: Gender, state: CaseState, tanwin: boolean): string {
  if (n === 1) {
    const base = formGender === 'm' ? 'وَاحِد' : 'وَاحِدَة';
    const ending = tanwin ? (state === 'nasb' && formGender === 'f' ? 'ً' : TANWIN_END[state]) : MARK_END[state];
    return base + ending;
  }
  if (n === 2) {
    if (formGender === 'm') return state === 'raf' ? 'اثْنَانِ' : 'اثْنَيْنِ';
    return state === 'raf' ? 'اثْنَتَانِ' : 'اثْنَتَيْنِ';
  }
  if (n === 8 && formGender === 'm') {
    if (!tanwin) return state === 'nasb' ? 'ثَمَانِيَ' : 'ثَمَانِي';
    return state === 'nasb' ? 'ثَمَانِيًا' : 'ثَمَانٍ';
  }
  const stem = formGender === 'm' ? UNIT_STEM_M[n]! : UNIT_STEM_F[n]!;
  if (tanwin) {
    return stem + (state === 'nasb' && formGender === 'f' ? 'ً' : TANWIN_END[state]);
  }
  return stem + MARK_END[state];
}

function unitCompound(n: number, formGender: Gender): string {
  if (n === 8 && formGender === 'm') return 'ثَمَانِيَ';
  return `${(formGender === 'm' ? UNIT_STEM_M[n] : UNIT_STEM_F[n])!}َ`;
}

function hundredWord(h: number, state: CaseState, construct: boolean): string {
  if (h === 1) return construct ? `مِئَة${MARK_END[state]}` : `مِئَة${state === 'nasb' ? 'ً' : TANWIN_END[state]}`;
  if (h === 2) return construct ? (state === 'raf' ? 'مِئَتَا' : 'مِئَتَي') : state === 'raf' ? 'مِئَتَانِ' : 'مِئَتَيْنِ';
  const unit = h === 8 ? (state === 'nasb' ? 'ثَمَانِيَ' : 'ثَمَانِي') : `${UNIT_STEM_M[h]!}${MARK_END[state]}`;
  return `${unit}${construct ? 'مِئَةِ' : 'مِئَةٍ'}`;
}

function distinctOptions(right: string, candidates: readonly string[], limit = 3): readonly string[] {
  const out = [right];
  for (const c of candidates) {
    if (out.length >= limit) break;
    if (c && c !== right && !out.includes(c)) out.push(c);
  }
  return out;
}

function roleLabel(state: CaseState, isFirst: boolean, mode: NumberMode): string {
  if (mode === 'year-sana' || mode === 'year-aam') return isFirst ? 'مضاف إليه' : 'معطوف';
  if (!isFirst) return 'معطوف';
  return state === 'raf' ? 'مبتدأ مؤخر' : state === 'nasb' ? 'مفعول به' : 'اسم مخفوض';
}

function caseDesc(role: string, state: CaseState, built: boolean, sign?: string): string {
  if (built) return `${role}، مبني على الفتح في محل ${PLACE_AR[state]}`;
  return `${role} ${STATE_AR[state]}، وعلامة ${state === 'raf' ? 'رفعه' : state === 'nasb' ? 'نصبه' : 'خفضه'} ${sign ?? MARK_AR[state]}`;
}

function composeSmallBlock(
  n: number,
  nounGender: Gender,
  state: CaseState,
  isFirst: boolean,
  governsNoun: boolean,
  mode: NumberMode,
  prefixWa: boolean,
): NumberToken {
  const role = roleLabel(state, isFirst, mode);
  const wrap = (s: string) => (prefixWa ? withWa(s) : s);

  if (n >= 1 && n <= 10) {
    const formGender = n <= 2 ? nounGender : flip(nounGender);
    const polarity: Polarity = n <= 2 ? 'agree' : n === 10 ? 'chameleon-oppose' : 'oppose';
    const tanwin = !governsNoun || n <= 2;
    const raw = unitForm(n, formGender, state, tanwin);
    const opp = unitForm(n, flip(formGender), state, tanwin);
    const wrongCase = unitForm(n, formGender, otherState(state), tanwin);
    const text =
      n === 10
        ? `${formGender === 'f' ? 'عَشَرَة' : 'عَشْر'}${governsNoun ? MARK_END[state] : state === 'nasb' && formGender === 'f' ? 'ً' : TANWIN_END[state]}`
        : raw;
    const altTen =
      n === 10
        ? `${formGender === 'f' ? 'عَشْر' : 'عَشَرَة'}${governsNoun ? MARK_END[state] : state === 'nasb' && formGender === 'f' ? 'ً' : TANWIN_END[state]}`
        : opp;
    const sign =
      n === 2
        ? state === 'raf'
          ? 'الألف (ملحق بالمثنى)'
          : 'الياء (ملحق بالمثنى)'
        : n === 8 && formGender === 'm' && state !== 'nasb'
          ? state === 'raf'
            ? 'الضمة المقدرة على الياء'
            : 'الكسرة المقدرة على الياء'
          : MARK_AR[state];
    return {
      id: `small-${n}`,
      text: wrap(text),
      role,
      state,
      built: false,
      polarity,
      governsNoun,
      irab: `${caseDesc(role, state, false, sign)}${governsNoun && n >= 3 ? '، وهو مضاف' : ''}`,
      contrasts: distinctOptions(wrap(text), [wrap(altTen), wrap(wrongCase)]),
    };
  }

  if (n === 11) {
    const text = nounGender === 'm' ? 'أَحَدَ عَشَرَ' : 'إِحْدَى عَشْرَةَ';
    const wrongGender = nounGender === 'm' ? 'إِحْدَى عَشْرَةَ' : 'أَحَدَ عَشَرَ';
    const wrongTen = nounGender === 'm' ? 'أَحَدَ عَشْرَةَ' : 'إِحْدَى عَشَرَ';
    return {
      id: 'n-11',
      text: wrap(text),
      role,
      state,
      built: true,
      polarity: 'agree',
      governsNoun,
      irab: `${role}، عدد مركب مبني على فتح الجزأين في محل ${PLACE_AR[state]}`,
      contrasts: distinctOptions(wrap(text), [wrap(wrongGender), wrap(wrongTen)]),
    };
  }

  if (n === 12) {
    const first = nounGender === 'm' ? (state === 'raf' ? 'اثْنَا' : 'اثْنَيْ') : state === 'raf' ? 'اثْنَتَا' : 'اثْنَتَيْ';
    const wrongCase = nounGender === 'm' ? (state === 'raf' ? 'اثْنَيْ' : 'اثْنَا') : state === 'raf' ? 'اثْنَتَيْ' : 'اثْنَتَا';
    const wrongGender = nounGender === 'm' ? (state === 'raf' ? 'اثْنَتَا' : 'اثْنَتَيْ') : state === 'raf' ? 'اثْنَا' : 'اثْنَيْ';
    const second = tenWord(nounGender);
    const text = `${first} ${second}`;
    return {
      id: 'n-12',
      text: wrap(text),
      role,
      state,
      built: false,
      polarity: 'agree',
      governsNoun,
      irab: `الجزء الأول: ${caseDesc(role, state, false, state === 'raf' ? 'الألف (ملحق بالمثنى)' : 'الياء (ملحق بالمثنى)')} وحُذفت النون، والجزء الثاني: مبني على الفتح`,
      contrasts: distinctOptions(wrap(text), [wrap(`${wrongCase} ${second}`), wrap(`${wrongGender} ${second}`)]),
    };
  }

  if (n >= 13 && n <= 19) {
    const u = n - 10;
    const uGender = flip(nounGender);
    const first = unitCompound(u, uGender);
    const second = tenWord(nounGender);
    const text = `${first} ${second}`;
    const wrongGender = `${unitCompound(u, nounGender)} ${tenWord(flip(nounGender))}`;
    const wrongTen = `${first} ${tenWord(flip(nounGender))}`;
    return {
      id: `teen-${n}`,
      text: wrap(text),
      role,
      state,
      built: true,
      polarity: 'chameleon-agree',
      governsNoun,
      irab: `${role}، عدد مركب مبني على فتح الجزأين في محل ${PLACE_AR[state]}`,
      contrasts: distinctOptions(wrap(text), [wrap(wrongGender), wrap(wrongTen)]),
    };
  }

  const tens = Math.floor(n / 10);
  const unit = n % 10;
  const tensText = tensWord(tens, state);
  const tensWrong = tensWord(tens, otherState(state));
  if (unit === 0) {
    return {
      id: `tens-${n}`,
      text: wrap(tensText),
      role,
      state,
      built: false,
      polarity: 'neutral',
      governsNoun,
      irab: caseDesc(role, state, false, state === 'raf' ? 'الواو (ملحق بجمع المذكر السالم)' : 'الياء (ملحق بجمع المذكر السالم)'),
      contrasts: distinctOptions(wrap(tensText), [wrap(tensWrong)]),
    };
  }

  const uGender = unit <= 2 ? nounGender : flip(nounGender);
  const unitText = unitForm(unit, uGender, state, true);
  const wrongUnitGender = unitForm(unit, flip(uGender), state, true);
  const wrongUnitCase = unitForm(unit, uGender, otherState(state), true);
  const text = `${unitText} وَ${tensText}`;
  return {
    id: `conj-${n}`,
    text: wrap(text),
    role,
    state,
    built: false,
    polarity: unit <= 2 ? 'agree' : 'oppose',
    governsNoun,
    irab: `${unitText}: ${caseDesc(role, state, false)}، و${tensText}: معطوف ${STATE_AR[state]} وعلامة ${state === 'raf' ? 'رفعه الواو' : state === 'nasb' ? 'نصبه الياء' : 'خفضه الياء'}`,
    contrasts: distinctOptions(wrap(text), [wrap(`${wrongUnitGender} وَ${tensText}`), wrap(`${wrongUnitCase} وَ${tensWrong}`)]),
  };
}

function composeHundredsBlock(
  h: number,
  state: CaseState,
  isFirst: boolean,
  governsNoun: boolean,
  mode: NumberMode,
  prefixWa: boolean,
): NumberToken {
  const role = roleLabel(state, isFirst, mode);
  const wrap = (s: string) => (prefixWa ? withWa(s) : s);
  const text = hundredWord(h, state, governsNoun);
  const wrong1 = hundredWord(h, state === 'raf' ? 'khafd' : 'raf', governsNoun);
  const wrong2 = hundredWord(h, state === 'nasb' ? 'khafd' : 'nasb', governsNoun);
  const irab =
    h === 1
      ? `${caseDesc(role, state, false)}${governsNoun ? '، وهو مضاف' : ''}`
      : h === 2
        ? `${caseDesc(role, state, false, state === 'raf' ? 'الألف (مثنى)' : 'الياء (مثنى)')}${governsNoun ? '، وحُذفت النون للإضافة' : ''}`
        : `${role} ${STATE_AR[state]}، و«مِئَة»: مضاف إليه مخفوض بالكسرة`;
  return {
    id: `h-${h}`,
    text: wrap(text),
    role,
    state,
    built: false,
    polarity: h <= 2 ? 'neutral' : 'oppose',
    governsNoun,
    irab,
    contrasts: distinctOptions(wrap(text), [wrap(wrong1), wrap(wrong2)]),
  };
}

function composeThousandsBlock(
  k: number,
  state: CaseState,
  isFirst: boolean,
  governsNoun: boolean,
  mode: NumberMode,
  prefixWa: boolean,
): NumberToken {
  const role = roleLabel(state, isFirst, mode);
  const wrap = (s: string) => (prefixWa ? withWa(s) : s);

  if (k === 1) {
    const text = governsNoun ? `أَلْف${MARK_END[state]}` : `أَلْف${TANWIN_END[state]}`;
    const alt1 = governsNoun ? `أَلْف${TANWIN_END[state]}` : `أَلْف${MARK_END[state]}`;
    const alt2 = governsNoun ? `أَلْف${MARK_END[otherState(state)]}` : `أَلْف${TANWIN_END[otherState(state)]}`;
    return {
      id: 'k-1',
      text: wrap(text),
      role,
      state,
      built: false,
      polarity: 'neutral',
      governsNoun,
      irab: `${caseDesc(role, state, false)}${governsNoun ? '، وهو مضاف' : ''}`,
      contrasts: distinctOptions(wrap(text), [wrap(alt1), wrap(alt2)]),
    };
  }
  if (k === 2) {
    const text = governsNoun ? (state === 'raf' ? 'أَلْفَا' : 'أَلْفَي') : state === 'raf' ? 'أَلْفَانِ' : 'أَلْفَيْنِ';
    const alt1 = governsNoun ? (state === 'raf' ? 'أَلْفَانِ' : 'أَلْفَيْنِ') : state === 'raf' ? 'أَلْفَا' : 'أَلْفَي';
    const alt2 = governsNoun ? (state === 'raf' ? 'أَلْفَي' : 'أَلْفَا') : state === 'raf' ? 'أَلْفَيْنِ' : 'أَلْفَانِ';
    return {
      id: 'k-2',
      text: wrap(text),
      role,
      state,
      built: false,
      polarity: 'neutral',
      governsNoun,
      irab: `${caseDesc(role, state, false, state === 'raf' ? 'الألف (مثنى)' : 'الياء (مثنى)')}${governsNoun ? '، وحُذفت النون للإضافة' : ''}`,
      contrasts: distinctOptions(wrap(text), [wrap(alt1), wrap(alt2)]),
    };
  }
  if (k <= 10) {
    const u = k === 10 ? `عَشَرَة${MARK_END[state]}` : unitForm(k, 'f', state, false);
    const wrongU = k === 10 ? `عَشْر${MARK_END[state]}` : unitForm(k, 'm', state, false);
    const text = `${u} آلَاف${governsNoun ? 'ِ' : 'ٍ'}`;
    return {
      id: `k-${k}`,
      text: wrap(text),
      role,
      state,
      built: false,
      polarity: 'oppose',
      governsNoun,
      irab: `${caseDesc(role, state, false)}، و«آلَاف»: مضاف إليه مخفوض بالكسرة${governsNoun ? '، وهو مضاف' : ''}`,
      contrasts: distinctOptions(wrap(text), [wrap(`${wrongU} آلَاف${governsNoun ? 'ِ' : 'ٍ'}`), wrap(`${u} آلَاف${governsNoun ? 'ٍ' : 'ِ'}`)]),
    };
  }
  const sub = composeCardinalTokens(k, 'm', state, mode, 'descending', isFirst);
  const lastNoun = k % 100 >= 11 ? (governsNoun ? 'أَلْفَ' : 'أَلْفًا') : governsNoun ? 'أَلْفِ' : 'أَلْفٍ';
  const joined = `${sub.map((t) => t.text).join(' ')} ${lastNoun}`;
  return {
    id: `k-${k}`,
    text: wrap(joined),
    role,
    state,
    built: false,
    polarity: 'neutral',
    governsNoun,
    irab: `${role} (${k} ألفًا)${governsNoun ? '، مضاف للمعدود' : ''}`,
    contrasts: distinctOptions(wrap(joined), [wrap(`${sub.map((t) => t.text).join(' ')} ${k % 100 >= 11 ? 'أَلْفٍ' : 'أَلْفًا'}`)]),
  };
}

function composeCardinalTokens(
  value: number,
  nounGender: Gender,
  state: CaseState,
  mode: NumberMode,
  order: ReadingOrder,
  firstFlag = true,
): NumberToken[] {
  const k = Math.floor(value / 1000);
  const h = Math.floor((value % 1000) / 100);
  const rem = value % 100;

  type PartKind = 'k' | 'h' | 'r';
  const parts: PartKind[] = [];
  if (order === 'descending') {
    if (k) parts.push('k');
    if (h) parts.push('h');
    if (rem) parts.push('r');
  } else {
    if (rem) parts.push('r');
    if (h) parts.push('h');
    if (k) parts.push('k');
  }

  return parts.map((kind, i) => {
    const isFirst = firstFlag && i === 0;
    const isLast = i === parts.length - 1;
    const governs = mode === 'cardinal' && isLast;
    const wa = !isFirst;
    if (kind === 'k') return composeThousandsBlock(k, state, isFirst, governs, mode, wa);
    if (kind === 'h') return composeHundredsBlock(h, state, isFirst, governs, mode, wa);
    return composeSmallBlock(rem, nounGender, state, isFirst, governs, mode, wa);
  });
}

function nounTokenFor(value: number, noun: CountedNoun, state: CaseState): NumberToken {
  const last100 = value % 100;
  let form: string;
  let rule: string;
  let wrong1: string;
  let wrong2: string;

  if (last100 >= 11) {
    form = noun.singular.nasb;
    rule = 'تمييز مفرد منصوب وعلامة نصبه الفتحة الظاهرة';
    wrong1 = noun.singular.khafd;
    wrong2 = noun.plural.khafd;
  } else if (last100 >= 3 && last100 <= 10) {
    form = noun.plural.khafd;
    rule = 'مضاف إليه جمع مخفوض وعلامة خفضه الكسرة الظاهرة';
    wrong1 = noun.singular.nasb;
    wrong2 = noun.singular.khafd;
  } else if (last100 === 0 && value >= 100) {
    form = noun.singular.khafd;
    rule = 'مضاف إليه مفرد مخفوض وعلامة خفضه الكسرة الظاهرة';
    wrong1 = noun.singular.nasb;
    wrong2 = noun.plural.khafd;
  } else if (value === 1) {
    form = noun.singular[state];
    rule = `المعدود (${STATE_AR[state]}) قبل العدد`;
    wrong1 = noun.singular[otherState(state)];
    wrong2 = noun.plural.khafd;
  } else if (value === 2) {
    form = noun.dual[state];
    rule = `المعدود مثنى (${STATE_AR[state]})`;
    wrong1 = noun.dual[otherState(state)];
    wrong2 = noun.plural.khafd;
  } else {
    form = noun.singular.khafd;
    rule = 'مضاف إليه مفرد مخفوض وعلامة خفضه الكسرة الظاهرة';
    wrong1 = noun.singular.nasb;
    wrong2 = noun.plural.khafd;
  }

  return {
    id: 'noun',
    text: form,
    role: last100 >= 11 ? 'تمييز' : value <= 2 ? 'موصوف' : 'مضاف إليه',
    state: last100 >= 11 ? 'nasb' : value <= 2 ? state : 'khafd',
    built: false,
    polarity: 'noun',
    governsNoun: false,
    irab: rule,
    contrasts: distinctOptions(form, [wrong1, wrong2]),
  };
}

function composeOrdinal(value: number, noun: CountedNoun, state: CaseState): ComposedNumber {
  const n = Math.max(1, Math.min(99, value));
  const g = noun.gender;
  const defSingular = `ال${noun.singular[state].replace(/ًا$/, '\u064e').replace('\u064b', '\u064e').replace('\u064c', '\u064f').replace('\u064d', '\u0650')}`;
  const cleanNounTok: NumberToken = {
    id: 'ord-noun',
    text: defSingular,
    role: 'موصوف',
    state,
    built: false,
    polarity: 'noun',
    governsNoun: false,
    irab: `الاسم الموصوف ${STATE_AR[state]}`,
    contrasts: [],
  };

  let text: string;
  let built = false;
  let irab: string;
  let contrasts: readonly string[];

  if (n <= 10) {
    const stem = g === 'm' ? ORDINAL_STEM_M[n]! : ORDINAL_STEM_F[n]!;
    const end = n === 1 && g === 'f' ? '' : n === 2 && g === 'm' ? (state === 'nasb' ? 'َ' : '') : MARK_END[state];
    text = stem + end;
    const wrongGender = g === 'm' ? ORDINAL_STEM_F[n]! + (n === 1 ? '' : MARK_END[state]) : ORDINAL_STEM_M[n]! + MARK_END[state];
    contrasts = distinctOptions(text, [wrongGender, stem + MARK_END[otherState(state)]]);
    irab = `نعت ${STATE_AR[state]}، يطابق المعدود تذكيرًا وتأنيثًا`;
  } else if (n <= 19) {
    const u = n - 10;
    const first = g === 'm' ? TEEN_ORD_M[u]! : TEEN_ORD_F[u]!;
    const second = tenWord(g);
    text = `${first} ${second}`;
    built = true;
    contrasts = distinctOptions(text, [
      `${g === 'm' ? TEEN_ORD_F[u]! : TEEN_ORD_M[u]!} ${tenWord(flip(g))}`,
      `${first} ${tenWord(flip(g))}`,
    ]);
    irab = `عدد ترتيبي مركب مبني على فتح الجزأين في محل ${PLACE_AR[state]} نعت`;
  } else {
    const t = Math.floor(n / 10);
    const u = n % 10;
    const tens = `ال${tensWord(t, state)}`;
    if (u === 0) {
      text = tens;
      contrasts = distinctOptions(text, [`ال${tensWord(t, otherState(state))}`]);
      irab = `نعت ${STATE_AR[state]}، وعلامة ${state === 'raf' ? 'رفعه الواو' : state === 'nasb' ? 'نصبه الياء' : 'خفضه الياء'}`;
    } else {
      const ordU =
        u === 1
          ? g === 'm'
            ? `الحَادِي${state === 'nasb' ? 'َ' : ''}`
            : `الحَادِيَة${MARK_END[state]}`
          : `${g === 'm' ? ORDINAL_STEM_M[u]! : ORDINAL_STEM_F[u]!}${u === 2 && g === 'm' ? (state === 'nasb' ? 'َ' : '') : MARK_END[state]}`;
      text = `${ordU} وَ${tens}`;
      contrasts = distinctOptions(text, [
        `${u === 1 ? (g === 'm' ? 'الحَادِيَةُ' : 'الحَادِي') : g === 'm' ? ORDINAL_STEM_F[u]! : ORDINAL_STEM_M[u]!} وَ${tens}`,
        `${ordU} وَال${tensWord(t, otherState(state))}`,
      ]);
      irab = `نعت ${STATE_AR[state]} ومعطوف ${STATE_AR[state]} (يطابقان المعدود)`;
    }
  }

  const ordTok: NumberToken = {
    id: 'ord',
    text,
    role: 'نعت',
    state,
    built,
    polarity: 'agree',
    governsNoun: false,
    irab,
    contrasts,
  };
  const prefix = state === 'raf' ? (g === 'f' ? 'هٰذِهِ' : 'هٰذَا') : state === 'nasb' ? 'رَأَيْتُ' : 'فِي';
  const tokens = [cleanNounTok, ordTok];
  return {
    spec: { value: n, noun, state, mode: 'ordinal', order: 'descending' },
    prefix,
    tokens,
    fullText: `${prefix} ${tokens.map((t) => t.text).join(' ')}`,
    ruleKey: n <= 10 ? 'ordinalSmall' : n <= 19 ? 'ordinalCompound' : 'ordinalConj',
  };
}

/** Composes any Arabic number expression (0–999,999) with full `irab` and minimal-contrast distractors. */
export function composeNumber(spec: NumberSpec): ComposedNumber {
  const value = Math.max(0, Math.min(999_999, Math.floor(spec.value)));
  if (spec.mode === 'ordinal') return composeOrdinal(value, spec.noun, spec.state);

  if (spec.mode === 'year-sana' || spec.mode === 'year-aam') {
    const gender: Gender = spec.mode === 'year-sana' ? 'f' : 'm';
    const prefix = spec.mode === 'year-sana' ? 'فِي سَنَةِ' : 'فِي عَامِ';
    const tokens =
      value === 0
        ? [{ id: 'zero', text: 'صِفْرٍ', role: 'مضاف إليه', state: 'khafd' as const, built: false, polarity: 'neutral' as const, governsNoun: false, irab: 'مضاف إليه مخفوض', contrasts: ['صِفْرٍ', 'صِفْرٌ', 'صِفْرًا'] }]
        : composeCardinalTokens(value, gender, 'khafd', spec.mode, spec.order);
    return {
      spec: { ...spec, value, state: 'khafd' },
      prefix,
      tokens,
      fullText: `${prefix} ${tokens.map((t) => t.text).join(' ')}`,
      ruleKey: spec.mode === 'year-sana' ? 'yearSana' : 'yearAam',
    };
  }

  const state = spec.state;
  const prefix = state === 'raf' ? 'هُنَاكَ' : state === 'nasb' ? 'رَأَيْتُ' : 'فِي';
  if (value === 0) {
    const tok: NumberToken = {
      id: 'zero',
      text: `صِفْر${TANWIN_END[state]}`,
      role: roleLabel(state, true, spec.mode),
      state,
      built: false,
      polarity: 'neutral',
      governsNoun: false,
      irab: caseDesc(roleLabel(state, true, spec.mode), state, false),
      contrasts: [`صِفْر${TANWIN_END[state]}`, `صِفْر${TANWIN_END[otherState(state)]}`],
    };
    return { spec: { ...spec, value }, prefix, tokens: [tok], fullText: `${prefix} ${tok.text}`, ruleKey: 'zero' };
  }

  if (value === 1 || value === 2) {
    const nounTok = nounTokenFor(value, spec.noun, state);
    const numTok = composeSmallBlock(value, spec.noun.gender, state, true, true, spec.mode, false);
    const tokens = [
      nounTok,
      { ...numTok, role: 'نعت', irab: value === 1 ? `نعت ${STATE_AR[state]} يطابق المعدود` : `نعت مثنى ${STATE_AR[state]} يطابق المعدود` },
    ];
    return { spec: { ...spec, value }, prefix, tokens, fullText: `${prefix} ${tokens.map((t) => t.text).join(' ')}`, ruleKey: 'oneTwo' };
  }

  const rem100 = value % 100;
  if (value >= 100 && (rem100 === 1 || rem100 === 2) && spec.order === 'descending') {
    const base = value - rem100;
    const baseTokens = composeCardinalTokens(base, spec.noun.gender, state, 'cardinal', 'descending');
    const nounHead: NumberToken = {
      id: 'noun',
      text: spec.noun.singular.khafd,
      role: 'مضاف إليه',
      state: 'khafd',
      built: false,
      polarity: 'noun',
      governsNoun: false,
      irab: 'مضاف إليه مفرد مخفوض بعد المئة أو الألف',
      contrasts: distinctOptions(spec.noun.singular.khafd, [spec.noun.singular.nasb, spec.noun.plural.khafd]),
    };
    const tailText =
      rem100 === 1
        ? `وَ${spec.noun.singular[state]} ${unitForm(1, spec.noun.gender, state, true)}`
        : `وَ${spec.noun.dual[state]}`;
    const tailTok: NumberToken = {
      id: `tail-${rem100}`,
      text: tailText,
      role: 'معطوف',
      state,
      built: false,
      polarity: 'agree',
      governsNoun: false,
      irab: rem100 === 1 ? 'الواحد بعد المئة أو الألف يُعطف بالمعدود مفردًا' : 'الاثنان بعد المئة أو الألف يُعطفان بالمعدود مثنًّى',
      contrasts: [tailText, `وَ${unitForm(rem100, spec.noun.gender, state, true)}`],
    };
    const tokens = [...baseTokens, nounHead, tailTok];
    return { spec: { ...spec, value }, prefix, tokens, fullText: `${prefix} ${tokens.map((t) => t.text).join(' ')}`, ruleKey: 'thousandTail' };
  }

  const numberTokens = composeCardinalTokens(value, spec.noun.gender, state, spec.mode, spec.order);
  const nounTok =
    spec.order === 'ascending' && value >= 100
      ? {
          id: 'noun',
          text: spec.noun.singular.khafd,
          role: 'مضاف إليه',
          state: 'khafd' as const,
          built: false,
          polarity: 'noun' as const,
          governsNoun: false,
          irab: 'مضاف إليه مفرد مخفوض لأن آخر عدد نُطق هو المئة أو الألف',
          contrasts: distinctOptions(spec.noun.singular.khafd, [spec.noun.singular.nasb, spec.noun.plural.khafd]),
        }
      : nounTokenFor(value, spec.noun, state);

  const tokens = [...numberTokens, nounTok];
  const ruleKey: ComposedNumber['ruleKey'] =
    spec.order === 'ascending' && value >= 100
      ? 'ascendingHundredPlus'
      : rem100 >= 11
        ? 'elevenNinetyNine'
        : rem100 >= 3 && rem100 <= 10
          ? 'threeTen'
          : 'hundredPlus';

  return { spec: { ...spec, value }, prefix, tokens, fullText: `${prefix} ${tokens.map((t) => t.text).join(' ')}`, ruleKey };
}

// ---------------------------------------------------------------- stable drill presets

const nounById = (id: string): CountedNoun => NUMBER_NOUNS.find((n) => n.id === id) ?? NUMBER_NOUNS[0]!;
const card = (id: string, value: number, noun: string, state: CaseState, order: ReadingOrder = 'descending'): NumberDrillPreset => ({
  id,
  spec: { value, noun: nounById(noun), state, mode: 'cardinal', order },
});

/** Stable persisted drill deck (`num/<id>`). Never renumber or delete IDs. */
export const NUMBER_DRILLS: readonly NumberDrillPreset[] = [
  card('p01', 1, 'cat', 'nasb'),
  card('p02', 2, 'book', 'raf'),
  card('p03', 3, 'cat', 'raf'),
  card('p04', 3, 'day', 'raf'),
  card('p05', 3, 'pound', 'raf'),
  card('p06', 8, 'night', 'khafd'),
  card('p07', 10, 'book', 'nasb'),
  card('p08', 10, 'cat', 'raf'),
  card('p09', 11, 'book', 'nasb'),
  card('p10', 12, 'cat', 'raf'),
  card('p11', 12, 'book', 'nasb'),
  card('p12', 17, 'book', 'nasb'),
  card('p13', 23, 'cat', 'raf'),
  card('p14', 28, 'cat', 'nasb'),
  card('p15', 300, 'dirham', 'raf'),
  card('p16', 1001, 'cat', 'raf'),
  card('p17', 1417, 'cat', 'raf', 'descending'),
  card('p18', 1417, 'cat', 'raf', 'ascending'),
  { id: 'p19', spec: { value: 1417, noun: nounById('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' } },
  { id: 'p20', spec: { value: 1417, noun: nounById('book'), state: 'khafd', mode: 'year-aam', order: 'descending' } },
  { id: 'p21', spec: { value: 2026, noun: nounById('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' } },
  { id: 'p22', spec: { value: 1, noun: nounById('cat'), state: 'raf', mode: 'ordinal', order: 'descending' } },
  { id: 'p23', spec: { value: 17, noun: nounById('book'), state: 'raf', mode: 'ordinal', order: 'descending' } },
  { id: 'p24', spec: { value: 22, noun: nounById('book'), state: 'khafd', mode: 'ordinal', order: 'descending' } },
];

export const numberKey = (presetId: string): string => `num/${presetId}`;

// ---------------------------------------------------------------- Tap Build state machine

function rotatedChoices(token: NumberToken | undefined, seed: number, slotPos: number): readonly string[] {
  if (!token) return [];
  const list = [...token.contrasts];
  const shift = (seed + slotPos) % Math.max(1, list.length);
  return [...list.slice(shift), ...list.slice(0, shift)];
}

function makeBuildAttempt(
  preset: NumberDrillPreset,
  composed: ComposedNumber,
  seed: number,
  slotPos: number,
  missed: boolean,
  finished: boolean,
  inspectIndex: number,
): NumberBuildAttempt {
  const activeTok = finished ? undefined : composed.tokens[slotPos];
  const self: NumberBuildAttempt = {
    kind: 'build',
    key: numberKey(preset.id),
    spec: preset.spec,
    composed,
    slotPos,
    choices: rotatedChoices(activeTok, seed, slotPos),
    missed,
    finished,
    inspectIndex,
    pick(value: string) {
      if (finished || !activeTok) return { next: self, hit: false };
      if (value !== activeTok.text) {
        return { next: makeBuildAttempt(preset, composed, seed, slotPos, true, false, -1), hit: false };
      }
      const last = slotPos + 1 >= composed.tokens.length;
      return {
        next: makeBuildAttempt(preset, composed, seed, last ? slotPos : slotPos + 1, missed, last, -1),
        hit: true,
      };
    },
    inspect(index: number) {
      if (!finished || index < 0 || index >= composed.tokens.length) return self;
      return makeBuildAttempt(preset, composed, seed, slotPos, missed, true, inspectIndex === index ? -1 : index);
    },
  };
  return self;
}

export function createNumberBuildAttempt(preset: NumberDrillPreset, seed = 0): NumberBuildAttempt {
  const composed = composeNumber(preset.spec);
  // Skip non-interactive ordinal noun token (0 contrasts).
  const firstPos = composed.tokens.findIndex((t) => t.contrasts.length >= 2);
  const start = firstPos >= 0 ? firstPos : 0;
  return makeBuildAttempt(preset, composed, seed, start, false, composed.tokens.length === 0, -1);
}

// ---------------------------------------------------------------- Spot Error state machine

interface AuditTokenSpec {
  readonly id: string;
  readonly shown: string;
  readonly right: string;
  readonly wrong: boolean;
  readonly irab: string;
}

function makeAuditAttempt(
  preset: NumberDrillPreset,
  composed: ComposedNumber,
  specs: readonly AuditTokenSpec[],
  errorCount: number,
  missed: boolean,
  resolved: boolean,
  hitIndex: number,
  wrongAllRight: boolean,
): NumberAuditAttempt {
  const tokens: NumberAuditTokenView[] = specs.map((s, i) => ({
    ...s,
    hit: resolved && hitIndex === i,
    dim: resolved && hitIndex !== i,
  }));

  const self: NumberAuditAttempt = {
    kind: 'audit',
    key: numberKey(preset.id),
    spec: preset.spec,
    composed,
    tokens,
    errorCount,
    missed,
    resolved,
    wrongAllRight,
    tapToken(index: number) {
      if (resolved) return { next: self, hit: false };
      const tok = specs[index];
      if (!tok) return { next: self, hit: false };
      if (tok.wrong) {
        return {
          next: makeAuditAttempt(preset, composed, specs, errorCount, missed, true, index, wrongAllRight),
          hit: true,
        };
      }
      return {
        next: makeAuditAttempt(preset, composed, specs, errorCount, true, false, -1, wrongAllRight),
        hit: false,
      };
    },
    tapAllRight() {
      if (resolved) return { next: self, hit: false };
      if (errorCount === 0) {
        return {
          next: makeAuditAttempt(preset, composed, specs, errorCount, missed, true, -1, false),
          hit: true,
          autoAdvance: true,
        };
      }
      return {
        next: makeAuditAttempt(preset, composed, specs, errorCount, true, false, -1, true),
        hit: false,
      };
    },
  };
  return self;
}

export function createNumberAuditAttempt(preset: NumberDrillPreset, seed = 0): NumberAuditAttempt {
  const composed = composeNumber(preset.spec);
  const candidates = composed.tokens.map((t, i) => ({ t, i })).filter(({ t }) => t.contrasts.length >= 2);
  const isClean = candidates.length === 0 || seed % 4 === 2;
  const pick = isClean ? null : candidates[seed % candidates.length]!;
  const specs: AuditTokenSpec[] = composed.tokens.map((t, i) =>
    pick && pick.i === i
      ? { id: t.id, shown: t.contrasts[1]!, right: t.text, wrong: true, irab: t.irab }
      : { id: t.id, shown: t.text, right: t.text, wrong: false, irab: t.irab },
  );
  return makeAuditAttempt(preset, composed, specs, pick ? 1 : 0, false, false, -1, false);
}

// ---------------------------------------------------------------- alternating session runner

export interface NumberSessionInput {
  readonly mode: NumberSessionMode;
  readonly progress: LearnerProgress;
  readonly rng?: Rng;
  readonly onStep?: () => void;
}

function makeAttemptFor(entry: NumberQueueEntry): NumberAttempt {
  return entry.kind === 'build'
    ? createNumberBuildAttempt(entry.preset, entry.seed)
    : createNumberAuditAttempt(entry.preset, entry.seed);
}

function buildNumberSession(
  input: NumberSessionInput,
  queue: RetryQueue<NumberQueueEntry>,
  attempt: NumberAttempt | null,
): NumberSession {
  const share = queue.total > 0 ? queue.firstTry / queue.total : 0;
  const passed = share >= PASS;

  const self: NumberSession = {
    mode: input.mode,
    queue,
    currentAttempt: attempt,
    passed,
    share,
    commitAttempt(finishedAttempt: NumberAttempt) {
      if (queue.answered || !queue.current) return self;
      const correct = !finishedAttempt.missed;
      if (input.mode !== 'free' && !queue.isRetry) {
        input.progress.record({ type: 'answer', key: finishedAttempt.key, correct });
      }
      return buildNumberSession(input, queue.record(correct), finishedAttempt);
    },
    advance() {
      if (queue.done) return self;
      input.onStep?.();
      const nextQueue = queue.advance();
      if (nextQueue.done && input.mode === 'quiz' && nextQueue.total > 0) {
        input.progress.record({
          type: 'quiz',
          lessonId: NUMBERS_LESSON_ID,
          share: nextQueue.firstTry / nextQueue.total,
        });
      }
      return buildNumberSession(input, nextQueue, nextQueue.current ? makeAttemptFor(nextQueue.current) : null);
    },
    restart() {
      input.onStep?.();
      return createNumberSession(input);
    },
  };
  return self;
}

export function createNumberSession(input: NumberSessionInput): NumberSession {
  const rng = input.rng ?? Math.random;
  const ranked = shuffle(NUMBER_DRILLS, rng).sort((a, b) => {
    if (input.mode !== 'drill') return 0;
    return input.progress.question(numberKey(a.id)).rank - input.progress.question(numberKey(b.id)).rank;
  });
  const picked = ranked.slice(0, SESSION_SIZE);
  const entries: NumberQueueEntry[] = picked.map((preset, i) => ({
    preset,
    // Alternate Tap Build and Spot Error strictly across the session.
    kind: i % 2 === 0 ? 'build' : 'audit',
    seed: i,
  }));
  const queue = createRetryQueue(entries);
  return buildNumberSession(input, queue, queue.current ? makeAttemptFor(queue.current) : null);
}

/** Returns unlock & progress stats for the 4th card in `#drills`. */
export function numberDrillOverview(progress: LearnerProgress): NumberOverview {
  const snap = progress.snapshot();
  const unlocked = Boolean(snap.lessons.get(NUMBERS_LESSON_ID)?.done);
  const answered = NUMBER_DRILLS.filter((p) => progress.question(numberKey(p.id)).box > 0).length;
  return { unlocked, answered, total: NUMBER_DRILLS.length };
}
