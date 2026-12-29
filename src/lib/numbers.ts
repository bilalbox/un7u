/**
 * The grammar of Arabic numbers and what they count (`العدد والمعدود`), in plain TypeScript.
 * `composeNumber()` words any number from 0 to 999,999, a year, or an ordinal, and gives
 * for each word its i'rab and the wrong forms worth telling it from.
 *
 * «أَلْف» is counted by the same rule as any other noun, so 103,000 is made as 103 books is.
 * The drills over these numbers are in `number-attempt.ts` and `number-session.ts`.
 *
 * All genitive terms use Kufan `خفض` (never `جر`).
 */

export type CaseState = 'raf' | 'nasb' | 'khafd';
export type Gender = 'm' | 'f';
export type NumberMode = 'cardinal' | 'year-sana' | 'year-aam' | 'ordinal';
export type ReadingOrder = 'descending' | 'ascending';
export type Polarity = 'agree' | 'oppose' | 'neutral' | 'chameleon-agree' | 'chameleon-oppose' | 'noun';

export interface CountedNoun {
  readonly id: string;
  readonly gender: Gender;
  readonly label: string;
  readonly singular: Record<CaseState, string>;
  readonly dual: Record<CaseState, string>;
  readonly plural: Record<CaseState, string>;
  /** Sign of the plural in خفض when it is not a visible كسرة (diptotes such as دَرَاهِم). */
  readonly pluralKhafdSign?: string;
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

/** What each mode can word; `composeNumber()` keeps to it. */
export const numberRange = (mode: NumberMode): { readonly min: number; readonly max: number } =>
  mode === 'ordinal' ? { min: 1, max: 99 } : { min: 0, max: 999_999 };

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
    pluralKhafdSign: 'الفتحة المقدرة على الياء المحذوفة لأنه لا ينصرف',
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
    pluralKhafdSign: 'الفتحة لأنه لا ينصرف',
    gloss: { en: 'dirham', id: 'dirham' },
    pluralGloss: { en: 'dirhams', id: 'dirham' },
  },
];

export const QUICK_NUMBERS = [1, 2, 3, 8, 10, 12, 17, 23, 300, 1417, 2026] as const;

// ---------------------------------------------------------------- words and their signs

/** A word and the sign it shows. */
interface Form {
  readonly text: string;
  readonly sign: string;
}

const STATE_AR: Record<CaseState, string> = { raf: 'مرفوع', nasb: 'منصوب', khafd: 'مخفوض' };
const PLACE_AR: Record<CaseState, string> = { raf: 'رفع', nasb: 'نصب', khafd: 'خفض' };
const SIGN_OF: Record<CaseState, string> = { raf: 'رفعه', nasb: 'نصبه', khafd: 'خفضه' };
const VOWEL_AR: Record<CaseState, string> = { raf: 'الضمة', nasb: 'الفتحة', khafd: 'الكسرة' };
const MARK_END: Record<CaseState, string> = { raf: '\u064f', nasb: '\u064e', khafd: '\u0650' };
const TANWIN_END: Record<CaseState, string> = { raf: '\u064c', nasb: '\u064b\u0627', khafd: '\u064d' };

const UNIT_STEM_M: Readonly<Record<number, string>> = {
  3: 'ثَلَاث',
  4: 'أَرْبَع',
  5: 'خَمْس',
  6: 'سِتّ',
  7: 'سَبْع',
  9: 'تِسْع',
  10: 'عَشْر',
};
const UNIT_STEM_F: Readonly<Record<number, string>> = {
  3: 'ثَلَاثَة',
  4: 'أَرْبَعَة',
  5: 'خَمْسَة',
  6: 'سِتَّة',
  7: 'سَبْعَة',
  8: 'ثَمَانِيَة',
  9: 'تِسْعَة',
  10: 'عَشَرَة',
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
const otherState = (s: CaseState): CaseState => (s === 'raf' ? 'nasb' : 'raf');
const visible = (state: CaseState): string => `${VOWEL_AR[state]} الظاهرة`;
const hidden = (state: CaseState, on: string): string => `${VOWEL_AR[state]} المقدرة على ${on}`;
const dualSign = (state: CaseState, kind: string): string => `${state === 'raf' ? 'الألف' : 'الياء'} لأنه ${kind}`;

/** A stem with its vowel, or with تنوين when nothing follows it closely. */
function ended(stem: string, state: CaseState, bound: boolean): string {
  if (bound) return stem + MARK_END[state];
  return stem + (state === 'nasb' && stem.endsWith('ة') ? '\u064b' : TANWIN_END[state]);
}

/** The form of a noun before what it is مضاف to: no تنوين, and no ن of the dual. */
const construct = (text: string): string =>
  text
    .replace(/\u064b\u0627?$/, '\u064e')
    .replace(/\u064c$/, '\u064f')
    .replace(/\u064d$/, '\u0650')
    .replace(/ن\u0650$/, '');

/** The noun with «ال»: no تنوين, and شدة on a sun letter. */
const definite = (text: string): string =>
  `ال${construct(text).replace(/^([تثدذرزسشصضطظلن][\u064e-\u0650])(?!\u0651)/, '$1\u0651')}`;

/** 1–10; `gender` is that of the form itself. */
function unitForm(n: number, gender: Gender, state: CaseState, bound: boolean): Form {
  if (n === 1) return { text: ended(gender === 'm' ? 'وَاحِد' : 'وَاحِدَة', state, bound), sign: visible(state) };
  if (n === 2) {
    const stem = gender === 'm' ? 'اثْن' : 'اثْنَت';
    return { text: stem + (state === 'raf' ? 'َانِ' : 'َيْنِ'), sign: dualSign(state, 'ملحق بالمثنى') };
  }
  if (n === 8 && gender === 'm') {
    if (state === 'nasb') return { text: bound ? 'ثَمَانِيَ' : 'ثَمَانِيًا', sign: visible(state) };
    // It keeps its ي before a noun, and drops it otherwise.
    return bound ? { text: 'ثَمَانِي', sign: hidden(state, 'الياء') } : { text: 'ثَمَانٍ', sign: hidden(state, 'الياء المحذوفة') };
  }
  return { text: ended((gender === 'm' ? UNIT_STEM_M : UNIT_STEM_F)[n]!, state, bound), sign: visible(state) };
}

function tensForm(tens: number, state: CaseState): Form {
  return {
    text: TENS_STEM[tens]! + (state === 'raf' ? 'ُونَ' : 'ِينَ'),
    sign: `${state === 'raf' ? 'الواو' : 'الياء'} لأنه ملحق بجمع المذكر السالم`,
  };
}

const teenUnit = (n: number, gender: Gender): string =>
  n === 8 && gender === 'm' ? 'ثَمَانِيَ' : ended((gender === 'm' ? UNIT_STEM_M : UNIT_STEM_F)[n]!, 'nasb', true);
const teenTen = (gender: Gender): string => (gender === 'm' ? 'عَشَرَ' : 'عَشْرَةَ');

function hundredForm(h: number, state: CaseState, bound: boolean): Form {
  if (h === 1) return { text: ended('مِئَة', state, bound), sign: visible(state) };
  if (h === 2) {
    const text = state === 'raf' ? 'مِئَتَانِ' : 'مِئَتَيْنِ';
    return { text: bound ? construct(text) : text, sign: dualSign(state, 'مثنى') };
  }
  const unit = unitForm(h, 'm', state, true);
  return { text: unit.text + ended('مِئَة', 'khafd', bound), sign: unit.sign };
}

/** The ordinal of 1–10; `joined` is for the 1 of 21, 31 and so on. */
function ordinalForm(n: number, gender: Gender, state: CaseState, joined = false): Form {
  if (n === 1 && gender === 'f' && !joined) return { text: ORDINAL_STEM_F[1]!, sign: hidden(state, 'الألف') };
  if (n <= 2 && gender === 'm' && (n === 2 || joined)) {
    const stem = n === 2 ? ORDINAL_STEM_M[2]! : 'الحَادِي';
    return state === 'nasb' ? { text: stem + MARK_END.nasb, sign: visible(state) } : { text: stem, sign: hidden(state, 'الياء') };
  }
  const stem = n === 1 && joined ? 'الحَادِيَة' : (gender === 'm' ? ORDINAL_STEM_M : ORDINAL_STEM_F)[n]!;
  return { text: stem + MARK_END[state], sign: visible(state) };
}

// ---------------------------------------------------------------- i'rab

/** "فاعل مرفوع، وعلامة رفعه الضمة الظاهرة"; اسم مخفوض already names its state. */
function signed(role: string, state: CaseState, sign: string): string {
  const named = role.endsWith(STATE_AR[state]) ? role : `${role} ${STATE_AR[state]}`;
  return `${named}، وعلامة ${SIGN_OF[state]} ${sign}`;
}

const BOUND = '، وهو مضاف';

// ---------------------------------------------------------------- numbers from their parts

/** A word of the number before it is known what it is in the sentence. */
interface Draft extends Pick<NumberToken, 'id' | 'text' | 'state' | 'built' | 'polarity' | 'governsNoun'> {
  /** Its own role, for a word whose number decides it; without one it has the role of the whole. */
  readonly role?: string;
  readonly irab: (role: string) => string;
  readonly wrong: readonly string[];
}

/** Words that stand together; «و» joins one group to the next. */
type Group = readonly Draft[];

/** What is counted: a noun of the deck, or «أَلْف» itself. */
type Counted = Pick<CountedNoun, 'gender' | 'singular' | 'dual' | 'plural' | 'pluralKhafdSign'>;

const THOUSAND: Counted = {
  gender: 'm',
  singular: { raf: 'أَلْفٌ', nasb: 'أَلْفًا', khafd: 'أَلْفٍ' },
  dual: { raf: 'أَلْفَانِ', nasb: 'أَلْفَيْنِ', khafd: 'أَلْفَيْنِ' },
  plural: { raf: 'آلَافٌ', nasb: 'آلَافًا', khafd: 'آلَافٍ' },
};

const isOneOrTwo = (n: number): n is 1 | 2 => n === 1 || n === 2;

function smallDraft(n: number, counted: Gender, state: CaseState, bound: boolean): Draft {
  const base = { state, built: false, governsNoun: bound };
  if (n <= 10) {
    const agrees = n <= 2;
    const gender = agrees ? counted : flip(counted);
    const form = unitForm(n, gender, state, bound);
    return {
      ...base,
      id: `unit-${n}`,
      text: form.text,
      polarity: agrees ? 'agree' : n === 10 ? 'chameleon-oppose' : 'oppose',
      irab: (role) => signed(role, state, form.sign) + (bound ? BOUND : ''),
      wrong: [unitForm(n, flip(gender), state, bound).text, unitForm(n, gender, otherState(state), bound).text],
    };
  }
  if (n === 12) {
    const first = (g: Gender, s: CaseState) => construct(unitForm(2, g, s, false).text);
    const ten = teenTen(counted);
    return {
      ...base,
      id: 'teen-12',
      text: `${first(counted, state)} ${ten}`,
      polarity: 'agree',
      irab: (role) =>
        `الجزء الأول: ${signed(role, state, dualSign(state, 'ملحق بالمثنى'))}، وحُذفت النون، والجزء الثاني: مبني على الفتح`,
      wrong: [`${first(counted, otherState(state))} ${ten}`, `${first(flip(counted), state)} ${ten}`],
    };
  }
  if (n < 20) {
    const first = (g: Gender) => (n === 11 ? (g === 'm' ? 'أَحَدَ' : 'إِحْدَى') : teenUnit(n - 10, flip(g)));
    return {
      ...base,
      id: `teen-${n}`,
      text: `${first(counted)} ${teenTen(counted)}`,
      built: true,
      polarity: n === 11 ? 'agree' : 'chameleon-agree',
      irab: (role) => `${role}، عدد مركب مبني على فتح الجزأين في محل ${PLACE_AR[state]}`,
      wrong: [`${first(flip(counted))} ${teenTen(flip(counted))}`, `${first(counted)} ${teenTen(flip(counted))}`],
    };
  }
  const tens = tensForm(Math.floor(n / 10), state);
  const wrongTens = tensForm(Math.floor(n / 10), otherState(state)).text;
  const unit = n % 10;
  if (!unit) {
    return {
      ...base,
      id: `tens-${n}`,
      text: tens.text,
      polarity: 'neutral',
      irab: (role) => signed(role, state, tens.sign),
      wrong: [wrongTens],
    };
  }
  const gender = unit <= 2 ? counted : flip(counted);
  const form = unitForm(unit, gender, state, false);
  return {
    ...base,
    id: `conj-${n}`,
    text: `${form.text} وَ${tens.text}`,
    polarity: unit <= 2 ? 'agree' : 'oppose',
    irab: (role) => `${form.text}: ${signed(role, state, form.sign)}، و${tens.text}: ${signed('معطوف', state, tens.sign)}`,
    wrong: [
      `${unitForm(unit, flip(gender), state, false).text} وَ${tens.text}`,
      `${unitForm(unit, gender, otherState(state), false).text} وَ${wrongTens}`,
    ],
  };
}

function hundredDraft(h: number, state: CaseState, bound: boolean): Draft {
  const form = hundredForm(h, state, bound);
  const tail =
    h <= 2
      ? bound ? (h === 2 ? '، وحُذفت النون للإضافة' : BOUND) : ''
      : `${BOUND}، و«مِئَة»: ${signed('مضاف إليه', 'khafd', visible('khafd'))}${bound ? BOUND : ''}`;
  return {
    id: `hundred-${h}`,
    text: form.text,
    state,
    built: false,
    polarity: h <= 2 ? 'neutral' : 'oppose',
    governsNoun: bound,
    irab: (role) => signed(role, state, form.sign) + tail,
    wrong: [
      hundredForm(h, state === 'raf' ? 'khafd' : 'raf', bound).text,
      hundredForm(h, state === 'nasb' ? 'khafd' : 'nasb', bound).text,
    ],
  };
}

/** One or two of a noun: the noun alone says how many. */
function aloneDraft(n: 1 | 2, noun: Counted, state: CaseState): Draft {
  const forms = n === 1 ? noun.singular : noun.dual;
  const sign = n === 1 ? visible(state) : dualSign(state, 'مثنى');
  return {
    id: 'noun',
    text: forms[state],
    state,
    built: false,
    polarity: 'noun',
    governsNoun: false,
    irab: (role) => signed(role, state, sign),
    wrong: [forms[otherState(state)], noun.plural.khafd],
  };
}

/** One or two thousand; unlike a counted noun it is a number, so its تنوين or ن can be wrong too. */
function aloneThousand(n: 1 | 2, state: CaseState, bound: boolean): Draft {
  const forms = n === 1 ? THOUSAND.singular : THOUSAND.dual;
  const form = (s: CaseState, b: boolean) => (b ? construct(forms[s]) : forms[s]);
  const draft = aloneDraft(n, THOUSAND, state);
  return {
    ...draft,
    id: 'thousand',
    text: form(state, bound),
    polarity: 'neutral',
    governsNoun: bound,
    irab: (role) => draft.irab(role) + (bound ? (n === 2 ? '، وحُذفت النون للإضافة' : BOUND) : ''),
    wrong: [form(state, !bound), form(otherState(state), bound)],
  };
}

/** The noun after its number; `last` is the last number said before it, from 0 (a hundred or thousand) to 99. */
function countedDraft(last: number, noun: Counted, bound: boolean): Draft {
  const [text, role, sign, wrong] =
    last >= 11
      ? ([noun.singular.nasb, 'تمييز مفرد', visible('nasb'), [noun.singular.khafd, noun.plural.khafd]] as const)
      : last >= 3
        ? ([noun.plural.khafd, 'مضاف إليه جمع', noun.pluralKhafdSign ?? visible('khafd'), [noun.singular.nasb, noun.singular.khafd]] as const)
        : ([noun.singular.khafd, 'مضاف إليه مفرد', visible('khafd'), [noun.singular.nasb, noun.plural.khafd]] as const);
  const state = last >= 11 ? 'nasb' : 'khafd';
  const form = (t: string) => (bound ? construct(t) : t);
  return {
    id: 'noun',
    text: form(text),
    role: last >= 11 ? 'تمييز' : 'مضاف إليه',
    state,
    built: false,
    polarity: 'noun',
    governsNoun: bound,
    irab: () => signed(role, state, sign) + (bound ? BOUND : ''),
    wrong: wrong.map(form),
  };
}

/** The number itself; `bound` when what it counts follows at once. */
function numberGroups(n: number, gender: Gender, state: CaseState, order: ReadingOrder, bound: boolean): Group[] {
  const thousands = Math.floor(n / 1000);
  const hundreds = Math.floor((n % 1000) / 100);
  const small = n % 100;
  const places: ((bound: boolean) => Group[])[] = [];
  if (thousands) places.push((b) => thousandGroups(thousands, state, b));
  if (hundreds) places.push((b) => [[hundredDraft(hundreds, state, b)]]);
  if (small) places.push((b) => [[smallDraft(small, gender, state, b)]]);
  if (order === 'ascending') places.reverse();
  return places.flatMap((groups, i) => groups(bound && i === places.length - 1));
}

const withNoun = (groups: readonly Group[], noun: Draft): Group[] => [...groups.slice(0, -1), [...groups.at(-1)!, noun]];

/** So many thousands, counted as any noun is, always from the largest place down. */
function thousandGroups(n: number, state: CaseState, bound: boolean): Group[] {
  if (isOneOrTwo(n)) return [[aloneThousand(n, state, bound)]];
  const rest = n % 100;
  if (isOneOrTwo(rest)) return [...thousandGroups(n - rest, state, false), [aloneThousand(rest, state, bound)]];
  return withNoun(numberGroups(n, THOUSAND.gender, state, 'descending', true), countedDraft(rest, THOUSAND, bound));
}

/** «وَقِطَّةٌ وَاحِدَةٌ» or «وَقِطَّتَانِ»: how 1 and 2 follow a hundred or a thousand. */
function trailingDraft(n: 1 | 2, noun: Counted, state: CaseState): Draft {
  const alone = aloneDraft(n, noun, state);
  if (n === 2) return { ...alone, id: 'trailing', polarity: 'agree', wrong: [noun.dual[otherState(state)], noun.plural[state]] };
  const one = unitForm(1, noun.gender, state, false);
  return {
    ...alone,
    id: 'trailing',
    text: `${alone.text} ${one.text}`,
    polarity: 'agree',
    irab: (role) => `${alone.irab(role)}، و«${one.text}»: ${signed('نعت', state, one.sign)}`,
    wrong: [
      `${alone.text} ${unitForm(1, flip(noun.gender), state, false).text}`,
      `${noun.singular[otherState(state)]} ${unitForm(1, noun.gender, otherState(state), false).text}`,
    ],
  };
}

/** Puts groups in a sentence: the first has the role of the whole, and the others are joined to it. */
function inSentence(groups: readonly Group[], role: string): NumberToken[] {
  return groups
    .flatMap((group, g) =>
      group.map((draft, i) => {
        const join = (text: string) => (g > 0 && i === 0 ? `وَ${text}` : text);
        const own = draft.role ?? (g > 0 ? 'معطوف' : role);
        const text = join(draft.text);
        return { ...draft, text, role: own, irab: draft.irab(own), contrasts: [...new Set([text, ...draft.wrong.map(join)])].slice(0, 3) };
      }),
    )
    .map(({ wrong: _, ...token }, i) => ({ ...token, id: `${i}-${token.id}` }));
}

// ---------------------------------------------------------------- the whole phrase

type Phrase = Pick<ComposedNumber, 'prefix' | 'ruleKey'> & { readonly tokens: NumberToken[] };

const ROLE: Record<CaseState, string> = { raf: 'مبتدأ مؤخر', nasb: 'مفعول به', khafd: 'اسم مخفوض' };
const PREFIX: Record<CaseState, string> = { raf: 'هُنَاكَ', nasb: 'رَأَيْتُ', khafd: 'فِي' };

function zero(state: CaseState, role: string): NumberToken[] {
  const wrong = (['raf', 'nasb', 'khafd'] as const).filter((s) => s !== state).map((s) => ended('صِفْر', s, false));
  return inSentence(
    [[{ id: 'zero', text: ended('صِفْر', state, false), state, built: false, polarity: 'neutral', governsNoun: false, irab: (r) => signed(r, state, visible(state)), wrong }]],
    role,
  );
}

function composeYear(value: number, mode: 'year-sana' | 'year-aam', order: ReadingOrder): Phrase {
  const sana = mode === 'year-sana';
  return {
    prefix: sana ? 'فِي سَنَةِ' : 'فِي عَامِ',
    ruleKey: sana ? 'yearSana' : 'yearAam',
    tokens: value ? inSentence(numberGroups(value, sana ? 'f' : 'm', 'khafd', order, false), 'مضاف إليه') : zero('khafd', 'مضاف إليه'),
  };
}

function composeCardinal(value: number, noun: Counted, state: CaseState, order: ReadingOrder): Phrase {
  const role = ROLE[state];
  const prefix = PREFIX[state];
  if (!value) return { prefix, ruleKey: 'zero', tokens: zero(state, role) };
  if (isOneOrTwo(value)) {
    const number = smallDraft(value, noun.gender, state, false);
    const adjective: Draft = { ...number, role: 'نعت', governsNoun: true, irab: (r) => `${number.irab(r)}، يطابق المعدود` };
    return { prefix, ruleKey: 'oneTwo', tokens: inSentence([[aloneDraft(value, noun, state), adjective]], role) };
  }

  const small = value % 100;
  const groups = (n: number, last: number) => withNoun(numberGroups(n, noun.gender, state, order, true), countedDraft(last, noun, false));
  if (order === 'ascending' && value > 100) {
    // The hundred or the thousand is said last, so it decides.
    const single = value < 1000 ? !small : !(value % 1000);
    return { prefix, ruleKey: single ? 'hundredPlus' : 'ascendingHundredPlus', tokens: inSentence(groups(value, 0), role) };
  }
  if (isOneOrTwo(small)) {
    return { prefix, ruleKey: 'thousandTail', tokens: inSentence([...groups(value - small, 0), [trailingDraft(small, noun, state)]], role) };
  }
  const ruleKey = small >= 11 ? 'elevenNinetyNine' : small ? 'threeTen' : 'hundredPlus';
  return { prefix, ruleKey, tokens: inSentence(groups(value, small), role) };
}

function composeOrdinal(n: number, noun: Counted, state: CaseState): Phrase {
  const g = noun.gender;
  const unit = n % 10;
  const base = { id: 'ordinal', role: 'نعت', state, built: false, polarity: 'agree', governsNoun: false } as const;
  let ordinal: Draft;
  if (n <= 10) {
    const form = ordinalForm(n, g, state);
    ordinal = {
      ...base,
      text: form.text,
      irab: (role) => `${signed(role, state, form.sign)}، يطابق المعدود تذكيرًا وتأنيثًا`,
      wrong: [
        ordinalForm(n, flip(g), state).text,
        // «الأُولَى» looks the same in every state.
        n === 1 && g === 'f' ? `الأَوَّلَة${MARK_END[state]}` : ordinalForm(n, g, otherState(state)).text,
      ],
    };
  } else if (n < 20) {
    const first = (gender: Gender) => (gender === 'm' ? TEEN_ORD_M : TEEN_ORD_F)[unit]!;
    ordinal = {
      ...base,
      text: `${first(g)} ${teenTen(g)}`,
      built: true,
      irab: (role) => `${role}، عدد ترتيبي مركب مبني على فتح الجزأين في محل ${PLACE_AR[state]}`,
      wrong: [`${first(flip(g))} ${teenTen(flip(g))}`, `${first(g)} ${teenTen(flip(g))}`],
    };
  } else {
    const tens = (s: CaseState): Form => {
      const form = tensForm(Math.floor(n / 10), s);
      return { ...form, text: definite(form.text) };
    };
    const right = tens(state);
    const form = unit ? ordinalForm(unit, g, state, true) : null;
    ordinal = form
      ? {
          ...base,
          text: `${form.text} وَ${right.text}`,
          irab: (role) => `${form.text}: ${signed(role, state, form.sign)}، و${right.text}: ${signed('معطوف', state, right.sign)}`,
          wrong: [`${ordinalForm(unit, flip(g), state, true).text} وَ${right.text}`, `${form.text} وَ${tens(otherState(state)).text}`],
        }
      : { ...base, text: right.text, irab: (role) => signed(role, state, right.sign), wrong: [tens(otherState(state)).text] };
  }
  // The noun is given, not asked.
  const head: Draft = { ...aloneDraft(1, noun, state), text: definite(noun.singular[state]), wrong: [] };
  return {
    prefix: state === 'raf' ? (g === 'f' ? 'هٰذِهِ' : 'هٰذَا') : PREFIX[state],
    ruleKey: n <= 10 ? 'ordinalSmall' : n < 20 ? 'ordinalCompound' : 'ordinalConj',
    tokens: inSentence([[head, ordinal]], state === 'raf' ? 'خبر' : ROLE[state]),
  };
}

/** Words a number in its phrase; a value outside `numberRange()` is brought to its nearest end. */
export function composeNumber(input: NumberSpec): ComposedNumber {
  const { noun, mode } = input;
  const { min, max } = numberRange(mode);
  const value = Math.max(min, Math.min(max, Math.floor(input.value)));
  const isYear = mode === 'year-sana' || mode === 'year-aam';
  const spec: NumberSpec = {
    ...input,
    value,
    state: isYear ? 'khafd' : input.state,
    order: mode === 'ordinal' ? 'descending' : input.order,
  };
  const phrase = isYear
    ? composeYear(value, mode, spec.order)
    : mode === 'ordinal'
      ? composeOrdinal(value, noun, spec.state)
      : composeCardinal(value, noun, spec.state, spec.order);
  return { spec, ...phrase, fullText: [phrase.prefix, ...phrase.tokens.map((t) => t.text)].join(' ') };
}
