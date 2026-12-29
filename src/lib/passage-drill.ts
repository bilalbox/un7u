/**
 * Deep Passage Drill module (plain TypeScript, zero Svelte runes, zero DOM).
 * Owns whole-passage rapid-fire i'rab drills (`tape` = Formula Tape, `audit` = Spot Error):
 * - Normalizes Drill Passage words via `analyze()` and `fadeWord()` (handling `"verb"`,
 *   duplicate sign variants, and un-parsed built words such as `q20-17[1]` safely)
 * - Fixed spatial pads (`STATUS_PAD`, `SIGN_BY_STATUS`) and overlap-free role chips
 * - Immutable `TapeAttempt` and `AuditAttempt` state machines with soft-bounce misses
 * - `createPassageDrillSession()` queue packing, harakat fade defaults, and strict
 *   per-word Leitner Mastery outcomes over existing `drill/<passageId>/<wordIndex>` keys
 */
import type { Collection, DrillWord, Passage } from '../content/types';
import { appCurriculum, type Curriculum } from './curriculum';
import { startDrill, type DrillRun } from './drill-run';
import { analyze, fadeWord, type Fade, type State } from './irab';
import { drillPool, isOpenDrillWord } from './passage-pool';
import type { LearnerProgress } from './progress';
import { ROLE_GROUPS } from './question/builders';
import { shuffle } from './question/markup';
import type { Rng } from './question/types';
import { cleanRounds, pickOne, startHunt, type Hunt, type HuntStep } from './spot-error';

export type DrillStyle = 'mixed' | 'tape' | 'audit';
export type PassageDrillStyle = Exclude<DrillStyle, 'mixed'>;
export type StatusChoice = State | 'mabni';
export type AuditField = 'role' | 'status' | 'mark';
export type TapeSlot = 'role' | 'status' | 'mark';

export interface WordOutcome {
  readonly key: string;
  readonly wordIndex: number;
  readonly correct: boolean;
}

export interface PadOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly sub?: string;
  readonly tone?: StatusChoice;
}

export interface ParsedPassageWord {
  readonly index: number;
  readonly raw: DrillWord;
  readonly text: string;
  readonly askable: boolean;
  readonly open: boolean;
  readonly roleRaw: string | null;
  readonly roleShort: string | null;
  readonly status: StatusChoice | null;
  readonly state: State | null;
  readonly isBuilt: boolean;
  readonly sign: string | null;
  readonly builtOn: string | null;
  readonly mark: string | null;
}

export interface ParsedPassage {
  readonly id: string;
  readonly source: string;
  readonly collection: Collection;
  readonly passage: Passage;
  readonly words: readonly ParsedPassageWord[];
  /** Indices of words asked in this run (open words in `drill`, all askable words in `free`). */
  readonly askedIndices: readonly number[];
}

export interface TapeWordView {
  readonly index: number;
  readonly text: string;
  readonly fullText: string;
  readonly irab: string;
  readonly raw: DrillWord;
  readonly asked: boolean;
  readonly active: boolean;
  readonly doneStatus: StatusChoice | null;
  readonly missed: boolean;
  readonly inspected: boolean;
}

export interface TapePickResult {
  readonly next: TapeAttempt;
  readonly hit: boolean;
}

export interface TapeAttempt {
  readonly kind: 'tape';
  readonly passage: ParsedPassage;
  readonly fade: Fade;
  readonly words: readonly TapeWordView[];
  readonly activeWord: TapeWordView | null;
  readonly inspectWord: TapeWordView | null;
  readonly slot: TapeSlot | null;
  readonly formula: {
    readonly role: string | null;
    readonly status: StatusChoice | null;
    readonly mark: string | null;
  };
  readonly options: readonly PadOption[];
  readonly finished: boolean;
  readonly cleanCount: number;
  readonly totalCount: number;
  readonly inspectIndex: number;
  pick(value: string): TapePickResult;
  inspect(wordIndex: number): TapeAttempt;
  withFade(fade: Fade): TapeAttempt;
  outcomes(): readonly WordOutcome[];
}

export interface AuditChipView {
  readonly field: AuditField;
  readonly label: string;
  readonly statusTone: StatusChoice | null;
  readonly hit: boolean;
  readonly fixLabel: string | null;
  readonly dim: boolean;
}

export interface AuditRowView {
  readonly wordIndex: number;
  readonly text: string;
  readonly hit: boolean;
  readonly chips: readonly AuditChipView[];
}

export interface AuditWordView {
  readonly index: number;
  readonly text: string;
  readonly asked: boolean;
}

export interface AuditTapResult {
  readonly next: AuditAttempt;
  readonly hit: boolean;
}

export interface AuditAttempt {
  readonly kind: 'audit';
  readonly passage: ParsedPassage;
  readonly fade: Fade;
  readonly words: readonly AuditWordView[];
  readonly rows: readonly AuditRowView[];
  readonly hasError: boolean;
  readonly resolved: boolean;
  readonly wrongAllRight: boolean;
  readonly cleanCount: number;
  readonly totalCount: number;
  tapChip(wordIndex: number, field: AuditField): AuditTapResult;
  tapAllRight(): AuditTapResult;
  withFade(fade: Fade): AuditAttempt;
  outcomes(): readonly WordOutcome[];
}

/** Where the error of a Spot Error round hides, or `null` for a round without one. */
export type AuditPlan = { readonly wordIndex: number; readonly field: AuditField } | null;

export type PassageAttempt = TapeAttempt | AuditAttempt;

export interface PassageDrillSessionInput {
  readonly style: PassageDrillStyle;
  readonly collection?: Collection;
  readonly lessonId?: string;
  readonly free: boolean;
  readonly harakat: 'fade' | 'full';
  readonly progress: LearnerProgress;
  readonly curriculum?: Curriculum;
  readonly rng?: Rng;
  readonly onStep?: () => void;
}

export interface PassageRound {
  readonly passage: ParsedPassage;
  /** For Spot Error only. */
  readonly plan: AuditPlan;
  readonly fade: Fade;
}

export type PassageDrillSession = DrillRun<PassageRound, PassageAttempt>;

/** How many words were right at once, of those that count. */
export const passageScore = ({ finished }: PassageDrillSession): { readonly clean: number; readonly asked: number } => ({
  clean: finished.reduce((n, a) => n + a.cleanCount, 0),
  asked: finished.reduce((n, a) => n + a.totalCount, 0),
});

// ---------------------------------------------------------------- canonical vocab & fixed pads

const SESSION_PASSAGES = 8;

export const STATUS_PAD: readonly PadOption<StatusChoice>[] = [
  { value: 'raf', label: 'مرفوع', sub: 'ـُ', tone: 'raf' },
  { value: 'nasb', label: 'منصوب', sub: 'ـَ', tone: 'nasb' },
  { value: 'khafd', label: 'مخفوض', sub: 'ـِ', tone: 'khafd' },
  { value: 'jazm', label: 'مجزوم', sub: 'ـْ', tone: 'jazm' },
  { value: 'mabni', label: 'مبني', sub: 'ثابت', tone: 'mabni' },
];

export const STATUS_LABELS: Readonly<Record<StatusChoice, string>> = {
  raf: 'مرفوع',
  nasb: 'منصوب',
  khafd: 'مخفوض',
  jazm: 'مجزوم',
  mabni: 'مبني',
};

/** Fixed unshuffled sign / built-on pads keyed by the learner's own status choice. */
export const SIGN_BY_STATUS: Readonly<Record<StatusChoice, readonly PadOption[]>> = {
  raf: [
    { value: 'الضمة الظاهرة', label: 'الضمة الظاهرة', sub: 'ـُ' },
    { value: 'الضمة المقدرة', label: 'الضمة المقدرة', sub: '(ـُ)' },
    { value: 'الواو', label: 'الواو', sub: 'و' },
    { value: 'الألف', label: 'الألف', sub: 'ا' },
    { value: 'ثبوت النون', label: 'ثبوت النون', sub: 'ون' },
  ],
  nasb: [
    { value: 'الفتحة الظاهرة', label: 'الفتحة الظاهرة', sub: 'ـَ' },
    { value: 'الفتحة المقدرة', label: 'الفتحة المقدرة', sub: '(ـَ)' },
    { value: 'الألف', label: 'الألف', sub: 'ا' },
    { value: 'الياء', label: 'الياء', sub: 'ي' },
    { value: 'الكسرة الظاهرة', label: 'الكسرة الظاهرة', sub: 'ـِ' },
    { value: 'حذف النون', label: 'حذف النون', sub: '∅ن' },
  ],
  khafd: [
    { value: 'الكسرة الظاهرة', label: 'الكسرة الظاهرة', sub: 'ـِ' },
    { value: 'الكسرة المقدرة', label: 'الكسرة المقدرة', sub: '(ـِ)' },
    { value: 'الياء', label: 'الياء', sub: 'ي' },
    { value: 'الفتحة الظاهرة', label: 'الفتحة الظاهرة', sub: 'ـَ' },
  ],
  jazm: [
    { value: 'السكون', label: 'السكون', sub: 'ـْ' },
    { value: 'حذف النون', label: 'حذف النون', sub: '∅ن' },
    { value: 'حذف حرف العلة', label: 'حذف العلة', sub: '∅' },
  ],
  mabni: [
    { value: 'الفتح', label: 'الفتح', sub: 'ـَ' },
    { value: 'الفتح المقدر', label: 'الفتح المقدر', sub: '(ـَ)' },
    { value: 'السكون', label: 'السكون', sub: 'ـْ' },
    { value: 'الضم', label: 'الضم', sub: 'ـُ' },
    { value: 'الكسر', label: 'الكسر', sub: 'ـِ' },
    { value: 'حذف النون', label: 'حذف النون', sub: '∅ن' },
    { value: 'حذف حرف العلة', label: 'حذف العلة', sub: '∅' },
  ],
};

/** Canonical ordered role catalog covering all 29 resolved Drill Passage roles. */
const ROLE_ORDER: readonly (readonly [full: string, short: string])[] = [
  ['مبتدأ', 'مبتدأ'],
  ['خبر المبتدأ', 'خبر المبتدأ'],
  ['فاعل', 'فاعل'],
  ['نائب فاعل', 'نائب فاعل'],
  ['اسم «كان» أو إحدى أخواتها', 'اسم كان'],
  ['خبر «كان» أو إحدى أخواتها', 'خبر كان'],
  ['اسم «إنّ» أو إحدى أخواتها', 'اسم إنّ'],
  ['خبر «إنّ» أو إحدى أخواتها', 'خبر إنّ'],
  ['اسم «لا» النافية للجنس', 'اسم لا'],
  ['خبر «لا» النافية للجنس', 'خبر لا'],
  ['مفعول به', 'مفعول به'],
  ['مفعول مطلق', 'مفعول مطلق'],
  ['مفعول لأجله', 'مفعول لأجله'],
  ['ظرف', 'ظرف'],
  ['حال', 'حال'],
  ['تمييز', 'تمييز'],
  ['مستثنى', 'مستثنى'],
  ['منادى', 'منادى'],
  ['نعت', 'نعت'],
  ['معطوف', 'معطوف'],
  ['توكيد', 'توكيد'],
  ['بدل', 'بدل'],
  ['اسم مخفوض بحرف', 'مخفوض بحرف'],
  ['مضاف إليه', 'مضاف إليه'],
  ['فعل ماضٍ', 'فعل ماضٍ'],
  ['فعل أمر', 'فعل أمر'],
  ['فعل مضارع مرفوع', 'مضارع مرفوع'],
  ['فعل مضارع منصوب', 'مضارع منصوب'],
  ['فعل مضارع مجزوم', 'مضارع مجزوم'],
];

const SHORT_ROLE = new Map<string, string>(ROLE_ORDER);

const EXTRA_ROLE_POOL: readonly string[] = [
  'فاعل',
  'مفعول به',
  'مبتدأ',
  'خبر المبتدأ',
  'مضاف إليه',
  'نعت',
  'ظرف',
  'نائب فاعل',
  'اسم مخفوض بحرف',
  'فعل ماضٍ',
  'فعل مضارع مرفوع',
];

/**
 * A wrong role for each right one. Never one of its own `ROLE_GROUPS`: those are too
 * close to call (حال or تمييز, بدل or توكيد) to be counted as an error.
 */
const SWAP_ROLE: Readonly<Record<string, string>> = {
  مبتدأ: 'فاعل',
  'خبر المبتدأ': 'فاعل',
  فاعل: 'مفعول به',
  'مفعول به': 'فاعل',
  'نائب فاعل': 'فاعل',
  'اسم «كان» أو إحدى أخواتها': 'خبر «كان» أو إحدى أخواتها',
  'خبر «كان» أو إحدى أخواتها': 'اسم «كان» أو إحدى أخواتها',
  'اسم «إنّ» أو إحدى أخواتها': 'خبر «إنّ» أو إحدى أخواتها',
  'خبر «إنّ» أو إحدى أخواتها': 'اسم «إنّ» أو إحدى أخواتها',
  'اسم «لا» النافية للجنس': 'خبر «لا» النافية للجنس',
  'خبر «لا» النافية للجنس': 'اسم «لا» النافية للجنس',
  'مفعول مطلق': 'مفعول به',
  'مفعول لأجله': 'مفعول به',
  ظرف: 'مفعول به',
  حال: 'مفعول به',
  تمييز: 'مفعول به',
  مستثنى: 'مفعول به',
  منادى: 'مبتدأ',
  نعت: 'حال',
  'اسم مخفوض بحرف': 'مفعول به',
  'مضاف إليه': 'نعت',
  'فعل ماضٍ': 'فعل مضارع مرفوع',
  'فعل أمر': 'فعل ماضٍ',
  'فعل مضارع مرفوع': 'فعل مضارع منصوب',
  'فعل مضارع منصوب': 'فعل مضارع مجزوم',
  'فعل مضارع مجزوم': 'فعل مضارع مرفوع',
};

/** معطوف, توكيد and بدل follow another word, so what they can be mistaken for goes by their status. */
const SWAP_FOLLOWER: Readonly<Record<StatusChoice, string>> = {
  raf: 'خبر المبتدأ',
  nasb: 'تمييز',
  khafd: 'مضاف إليه',
  jazm: 'خبر المبتدأ',
  mabni: 'خبر المبتدأ',
};
const FOLLOWERS = new Set(['معطوف', 'توكيد', 'بدل']);

const wrongRoleFor = (role: string, status: StatusChoice): string | undefined =>
  FOLLOWERS.has(role) ? SWAP_FOLLOWER[status] : SWAP_ROLE[role];

const SWAP_STATUS: Readonly<Record<StatusChoice, StatusChoice>> = {
  raf: 'nasb',
  nasb: 'raf',
  khafd: 'nasb',
  jazm: 'raf',
  mabni: 'raf',
};

const SWAP_SIGN: Readonly<Record<string, string>> = {
  'الضمة الظاهرة': 'الضمة المقدرة',
  'الضمة المقدرة': 'الضمة الظاهرة',
  'الفتحة الظاهرة': 'الفتحة المقدرة',
  'الفتحة المقدرة': 'الفتحة الظاهرة',
  'الكسرة الظاهرة': 'الفتحة الظاهرة',
  'الكسرة المقدرة': 'الكسرة الظاهرة',
  الواو: 'الضمة الظاهرة',
  الألف: 'الفتحة الظاهرة',
  الياء: 'الكسرة الظاهرة',
  السكون: 'حذف حرف العلة',
  'ثبوت النون': 'حذف النون',
  'حذف النون': 'ثبوت النون',
  'حذف حرف العلة': 'السكون',
};

const SWAP_BUILT_ON: Readonly<Record<string, string>> = {
  الفتح: 'السكون',
  // Not الفتح, which is right as far as it goes.
  'الفتح المقدر': 'السكون',
  السكون: 'الفتح',
  الضم: 'الفتح',
  الكسر: 'السكون',
  'حذف النون': 'السكون',
  'حذف حرف العلة': 'الفتح',
};

// ---------------------------------------------------------------- parsing helpers

/** Normalizes raw `analyze(word).sign` variants into canonical pad keys. */
export function normalizeDrillSign(sign: string | null): string | null {
  if (!sign) return null;
  if (sign === 'الضمة') return 'الضمة الظاهرة';
  if (sign === 'الفتحة') return 'الفتحة الظاهرة';
  if (sign === 'الكسرة') return 'الكسرة الظاهرة';
  return sign;
}

/** Resolves the English `"verb"` sentinel in Drill Passages into real Arabic. */
function resolveDrillRole(word: DrillWord): string | null {
  if (!word.role) return null;
  if (word.role === 'verb') return /^فعل أمر/.test(word.irab) ? 'فعل أمر' : 'فعل ماضٍ';
  return word.role;
}

/** Short label for compact rapid-fire chips while preserving canonical full identity. */
export function shortRoleLabel(roleRaw: string): string {
  return SHORT_ROLE.get(roleRaw) ?? roleRaw;
}

/** Parses one Drill Passage into normalized words ready for both `tape` and `audit`. */
export function parsePassage(
  collection: Collection,
  passage: Passage,
  options: { readonly free?: boolean; readonly isOpen?: (word: DrillWord) => boolean } = {},
): ParsedPassage {
  const free = Boolean(options.free);
  const isOpen = options.isOpen ?? (() => true);

  const words: ParsedPassageWord[] = passage.words.map((raw, index) => {
    const info = analyze(raw);
    const roleRaw = resolveDrillRole(raw);
    const short = roleRaw ? SHORT_ROLE.get(roleRaw) ?? null : null;
    const isBuilt = info.builtOn !== null;
    const status: StatusChoice | null = roleRaw ? (isBuilt ? 'mabni' : info.state) : null;
    const sign = !isBuilt ? normalizeDrillSign(info.sign) : null;
    const builtOn = isBuilt ? info.builtOn : null;
    const mark = isBuilt ? builtOn : sign;
    const askable = Boolean(roleRaw && short && status && mark);
    const open = askable && isOpen(raw);
    return {
      index,
      raw,
      text: raw.text,
      askable,
      open,
      roleRaw: askable ? roleRaw : null,
      roleShort: askable ? short : null,
      status: askable ? status : null,
      state: askable && !isBuilt ? info.state : null,
      isBuilt,
      sign: askable ? sign : null,
      builtOn: askable ? builtOn : null,
      mark: askable ? mark : null,
    };
  });

  const askedIndices = words.filter((w) => (free ? w.askable : w.open)).map((w) => w.index);
  return { id: passage.id, source: passage.source, collection, passage, words, askedIndices };
}

function overlapsRole(a: string, b: string): boolean {
  if (a === b) return true;
  return ROLE_GROUPS.some((g) => g.includes(a) && g.includes(b));
}

function roleChipsFor(passage: ParsedPassage): readonly PadOption[] {
  const needed = new Set<string>();
  for (const idx of passage.askedIndices) {
    const r = passage.words[idx]!.roleRaw;
    if (r) needed.add(r);
  }
  const present = [...needed];
  const target = Math.min(Math.max(present.length + 2, 4), Math.max(present.length, 7));
  for (const candidate of EXTRA_ROLE_POOL) {
    if (needed.size >= target) break;
    if (present.some((p) => overlapsRole(p, candidate))) continue;
    needed.add(candidate);
  }
  const out: PadOption[] = [];
  for (const [full, short] of ROLE_ORDER) {
    if (needed.has(full)) out.push({ value: full, label: short });
  }
  return out;
}

const wordKey = (passageId: string, wordIndex: number): string => `drill/${passageId}/${wordIndex}`;

// ---------------------------------------------------------------- TapeAttempt (Formula Tape)

interface TapeState {
  readonly passage: ParsedPassage;
  readonly fade: Fade;
  readonly cursorPos: number;
  readonly roleRaw: string | null;
  readonly statusVal: StatusChoice | null;
  readonly completed: Readonly<Record<number, StatusChoice>>;
  readonly missed: readonly number[];
  readonly finished: boolean;
  readonly inspectIndex: number;
}

function buildTapeAttempt(s: TapeState): TapeAttempt {
  const roleChips = roleChipsFor(s.passage);
  const activeIdx = s.finished ? -1 : (s.passage.askedIndices[s.cursorPos] ?? -1);
  const slot: TapeSlot | null = s.finished
    ? null
    : !s.roleRaw
      ? 'role'
      : !s.statusVal
        ? 'status'
        : 'mark';

  const words: TapeWordView[] = s.passage.words.map((w) => {
    const doneStatus = s.completed[w.index] ?? null;
    const asked = s.passage.askedIndices.includes(w.index);
    return {
      index: w.index,
      text: s.finished ? w.text : fadeWord(w.raw, s.fade),
      fullText: w.text,
      irab: w.raw.irab,
      raw: w.raw,
      asked,
      active: w.index === activeIdx,
      doneStatus,
      missed: s.missed.includes(w.index),
      inspected: s.finished && w.index === s.inspectIndex,
    };
  });

  const activeWord = words[activeIdx] ?? null;
  const activeParsed = activeIdx >= 0 ? s.passage.words[activeIdx]! : null;
  const inspectWord = s.finished && s.inspectIndex >= 0 ? (words[s.inspectIndex] ?? null) : null;
  const options: readonly PadOption[] =
    slot === 'role'
      ? roleChips
      : slot === 'status'
        ? STATUS_PAD
        : slot === 'mark' && s.statusVal
          ? SIGN_BY_STATUS[s.statusVal]
          : [];

  const cleanCount = s.passage.askedIndices.filter((i) => !s.missed.includes(i)).length;

  const self: TapeAttempt = {
    kind: 'tape',
    passage: s.passage,
    fade: s.fade,
    words,
    activeWord,
    inspectWord,
    slot,
    formula: {
      role: s.roleRaw ? shortRoleLabel(s.roleRaw) : null,
      status: s.statusVal,
      mark: null,
    },
    options,
    finished: s.finished,
    cleanCount,
    totalCount: s.passage.askedIndices.length,
    inspectIndex: s.inspectIndex,
    pick(value: string): TapePickResult {
      if (s.finished || !activeParsed || !slot) return { next: self, hit: false };
      const expected =
        slot === 'role' ? activeParsed.roleRaw : slot === 'status' ? activeParsed.status : activeParsed.mark;
      if (value !== expected) {
        const missed = s.missed.includes(activeParsed.index) ? s.missed : [...s.missed, activeParsed.index];
        return { next: buildTapeAttempt({ ...s, missed }), hit: false };
      }
      if (slot === 'role') return { next: buildTapeAttempt({ ...s, roleRaw: value }), hit: true };
      if (slot === 'status') {
        return { next: buildTapeAttempt({ ...s, statusVal: value as StatusChoice }), hit: true };
      }
      const completed = { ...s.completed, [activeParsed.index]: s.statusVal! };
      const last = s.cursorPos + 1 >= s.passage.askedIndices.length;
      return {
        next: buildTapeAttempt({
          ...s,
          cursorPos: last ? s.cursorPos : s.cursorPos + 1,
          roleRaw: null,
          statusVal: null,
          completed,
          finished: last,
        }),
        hit: true,
      };
    },
    inspect(wordIndex: number): TapeAttempt {
      if (!s.finished || wordIndex < 0 || wordIndex >= s.passage.words.length) return self;
      const nextIdx = s.inspectIndex === wordIndex ? -1 : wordIndex;
      return buildTapeAttempt({ ...s, inspectIndex: nextIdx });
    },
    withFade(fade: Fade): TapeAttempt {
      return fade === s.fade ? self : buildTapeAttempt({ ...s, fade });
    },
    outcomes(): readonly WordOutcome[] {
      if (!s.finished) return [];
      return s.passage.askedIndices
        .filter((idx) => s.passage.words[idx]!.open)
        .map((idx) => ({
          key: wordKey(s.passage.id, idx),
          wordIndex: idx,
          correct: !s.missed.includes(idx),
        }));
    },
  };
  return self;
}

export function createTapeAttempt(passage: ParsedPassage, fade: Fade = 0): TapeAttempt {
  return buildTapeAttempt({
    passage,
    fade,
    cursorPos: 0,
    roleRaw: null,
    statusVal: null,
    completed: {},
    missed: [],
    finished: passage.askedIndices.length === 0,
    inspectIndex: -1,
  });
}

// ---------------------------------------------------------------- AuditAttempt (Spot Error)

interface AuditRowSpec {
  readonly word: ParsedPassageWord;
  readonly shownRole: string;
  readonly shownStatus: StatusChoice;
  readonly shownMark: string;
  readonly mutatedField: AuditField | null;
  readonly rightLabel: string | null;
}

interface AuditState {
  readonly passage: ParsedPassage;
  readonly fade: Fade;
  readonly rows: readonly AuditRowSpec[];
  readonly hunt: Hunt;
}

function mutateWord(
  word: ParsedPassageWord,
  preferred: AuditField,
): { field: AuditField; shownRole: string; shownStatus: StatusChoice; shownMark: string; rightLabel: string } {
  const rightRole = word.roleShort!;
  const rightStatus = word.status!;
  const rightMark = word.mark!;

  const wrongFull = word.roleRaw ? wrongRoleFor(word.roleRaw, rightStatus) : undefined;
  if (preferred === 'role' && wrongFull) {
    return {
      field: 'role',
      shownRole: shortRoleLabel(wrongFull),
      shownStatus: rightStatus,
      shownMark: rightMark,
      rightLabel: rightRole,
    };
  }
  if (preferred === 'mark') {
    const wrongMark = word.isBuilt ? SWAP_BUILT_ON[rightMark] : SWAP_SIGN[rightMark];
    if (wrongMark && wrongMark !== rightMark) {
      return {
        field: 'mark',
        shownRole: rightRole,
        shownStatus: rightStatus,
        shownMark: wrongMark,
        rightLabel: rightMark,
      };
    }
  }
  return {
    field: 'status',
    shownRole: rightRole,
    shownStatus: SWAP_STATUS[rightStatus],
    shownMark: rightMark,
    rightLabel: STATUS_LABELS[rightStatus],
  };
}

const AUDIT_FIELDS: readonly AuditField[] = ['role', 'status', 'mark'];

function buildAuditAttempt(s: AuditState): AuditAttempt {
  const { hunt } = s;
  const { resolved } = hunt;
  const words: AuditWordView[] = s.passage.words.map((w) => ({
    index: w.index,
    text: resolved ? w.text : fadeWord(w.raw, s.fade),
    asked: s.passage.askedIndices.includes(w.index),
  }));

  const rows: AuditRowView[] = s.rows.map((r) => ({
    wordIndex: r.word.index,
    text: resolved ? r.word.text : fadeWord(r.word.raw, s.fade),
    hit: resolved && r.mutatedField !== null,
    chips: AUDIT_FIELDS.map((field) => {
      const hit = resolved && r.mutatedField === field;
      return {
        field,
        label: field === 'role' ? r.shownRole : field === 'status' ? STATUS_LABELS[r.shownStatus] : r.shownMark,
        statusTone: field === 'status' && !hit ? r.shownStatus : null,
        hit,
        fixLabel: hit ? r.rightLabel : null,
        dim: resolved && !hit,
      };
    }),
  }));

  // Strict Mastery: only the word with the error is verified, so a clean round counts for nothing.
  const verified = s.rows.find((r) => r.mutatedField !== null)?.word;
  const counts = Boolean(verified?.open);
  const after = ({ next, hit }: HuntStep): AuditTapResult => ({ next: next === hunt ? self : buildAuditAttempt({ ...s, hunt: next }), hit });

  const self: AuditAttempt = {
    kind: 'audit',
    passage: s.passage,
    fade: s.fade,
    words,
    rows,
    hasError: hunt.hasError,
    resolved,
    wrongAllRight: hunt.wrongAllRight,
    cleanCount: counts && !hunt.missed ? 1 : 0,
    totalCount: counts ? 1 : 0,
    tapChip(wordIndex, field) {
      const row = s.rows.find((r) => r.word.index === wordIndex);
      return row ? after(hunt.tap(row.mutatedField === field)) : { next: self, hit: false };
    },
    tapAllRight: () => after(hunt.tapAllRight()),
    withFade: (fade) => (fade === s.fade ? self : buildAuditAttempt({ ...s, fade })),
    outcomes: () =>
      resolved && verified?.open
        ? [{ key: wordKey(s.passage.id, verified.index), wordIndex: verified.index, correct: !hunt.missed }]
        : [],
  };
  return self;
}

export function createAuditAttempt(passage: ParsedPassage, plan: AuditPlan, fade: Fade = 1): AuditAttempt {
  const rows = passage.askedIndices.map((idx): AuditRowSpec => {
    const word = passage.words[idx]!;
    if (idx === plan?.wordIndex) {
      const { field, ...shown } = mutateWord(word, plan.field);
      return { word, ...shown, mutatedField: field };
    }
    return {
      word,
      shownRole: word.roleShort!,
      shownStatus: word.status!,
      shownMark: word.mark!,
      mutatedField: null,
      rightLabel: null,
    };
  });
  return buildAuditAttempt({ passage, fade, rows, hunt: startHunt(rows.some((r) => r.mutatedField !== null)) });
}

// ---------------------------------------------------------------- session runner

/** Plans the errors of a session at random, with each field coming up about equally often. */
export function planAudits(passages: readonly ParsedPassage[], rng: Rng): readonly AuditPlan[] {
  const clean = cleanRounds(passages.length, rng);
  let fields: AuditField[] = [];
  return passages.map((passage, i) => {
    if (clean[i] || !passage.askedIndices.length) return null;
    if (!fields.length) fields = shuffle<AuditField>(['role', 'status', 'mark'], rng);
    return { wordIndex: pickOne(passage.askedIndices, rng), field: fields.pop()! };
  });
}

function defaultFadeFor(
  passage: ParsedPassage,
  style: PassageDrillStyle,
  harakat: 'fade' | 'full',
  progress: LearnerProgress,
): Fade {
  if (harakat === 'full') return 0;
  const fades = passage.askedIndices.map((i) => progress.question(wordKey(passage.id, i)).fade);
  const minFade: Fade = fades.length ? (Math.min(...fades) as Fade) : 0;
  // Floor Spot Error at level 1 when fading is enabled so endings do not spoil status errors.
  return style === 'audit' && minFade < 1 ? 1 : minFade;
}

function packPassages(input: PassageDrillSessionInput, rng: Rng): readonly ParsedPassage[] {
  const { drills } = input.curriculum ?? appCurriculum;
  const { lessonId, collection, progress, free } = input;
  const isOpen = (w: DrillWord) => isOpenDrillWord(w, progress, lessonId);
  const candidates = shuffle(
    // A lesson takes its words from every collection.
    drillPool(drills, lessonId ? undefined : collection)
      .map((p) => parsePassage(p.collection, p.passage, { free, isOpen }))
      .filter((p) => p.askedIndices.length > 0),
    rng,
  );
  if (free) return candidates.slice(0, SESSION_PASSAGES);

  return candidates
    .map((p) => ({ p, best: Math.min(...p.askedIndices.map((i) => progress.question(wordKey(p.id, i)).rank)) }))
    .sort((a, b) => a.best - b.best || b.p.askedIndices.length - a.p.askedIndices.length)
    .slice(0, SESSION_PASSAGES)
    .map((x) => x.p);
}

export function createPassageDrillSession(input: PassageDrillSessionInput): PassageDrillSession {
  const { style, harakat, progress, rng = Math.random, onStep } = input;
  return startDrill<PassageRound, PassageAttempt>({
    onStep,
    entries() {
      const passages = packPassages(input, rng);
      const plans = style === 'audit' ? planAudits(passages, rng) : [];
      return passages.map((passage, i) => ({
        passage,
        plan: plans[i] ?? null,
        fade: defaultFadeFor(passage, style, harakat, progress),
      }));
    },
    start: ({ passage, plan, fade }) =>
      style === 'tape' ? createTapeAttempt(passage, fade) : createAuditAttempt(passage, plan, fade),
    finish(attempt) {
      for (const { key, correct } of attempt.outcomes()) progress.record({ type: 'answer', key, correct });
      // Passages are long: a missed word comes back in review, not at the end.
      return true;
    },
  });
}
