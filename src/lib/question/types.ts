import type {
  ChoiceQuestion,
  ClozeQuestion,
  Collection,
  Explanation,
  FindQuestion,
  LabelQuestion,
  Lesson,
  Locale,
  Passage,
  TypeQuestion,
  VocabWord,
} from '../../content/types';
import type { Fade } from '../irab';
import type { NumberAttempt, NumberDrillPreset, NumberQuestionKind } from '../number-attempt';

export type Rng = () => number;
export type LevelOf = (key: string) => Fade;

/** Typed prompt descriptor resolved at the Display Context seam (zero closures). */
export type PromptKey =
  | 'irab'
  | 'governor'
  | 'role'
  | 'verb'
  | 'builtOn'
  | 'sign'
  | 'roles'
  | 'endings'
  | 'wordMeaning';

export type QuestionPrompt =
  | { readonly kind: 'literal'; readonly text: string }
  | { readonly kind: 'key'; readonly key: PromptKey }
  | { readonly kind: 'findIrab'; readonly irab: string };

type Asked<T> = Omit<T, 'prompt'> & { readonly prompt: QuestionPrompt };
export type AskedChoice = Asked<ChoiceQuestion>;
export type AskedFind = Asked<FindQuestion>;
export type AskedLabel = Asked<LabelQuestion>;
/** A number of `NUMBER_DRILLS` to build, or to find the error in. */
export interface AskedNumber {
  readonly id: string;
  readonly type: 'number';
  readonly preset: NumberDrillPreset;
  readonly form: NumberQuestionKind;
  /** Of a Spot Error: there is no error to find. */
  readonly clean: boolean;
}
export type AskedQuestion = AskedChoice | AskedFind | AskedLabel | AskedNumber | ClozeQuestion | TypeQuestion;

export type QuestionKind = AskedQuestion['type'];
export type QuestionWay = 'choice' | 'find' | 'cloze' | 'type' | 'roles' | 'endings';
export type DerivedKind = 'irab' | 'word' | 'by' | 'roles' | 'endings';

/**
 * Explicit policy for showing the correct answer on a miss:
 * - `separate`: show "Answer: <solution>" in the result panel.
 * - `in-note`: `item.note` already states the exact answer verbatim (derived `irab`).
 * - `inline`: each missed tile shows its answer inline (`label`).
 */
export type SolutionDisplay = 'separate' | 'in-note' | 'inline';

export interface Item<Q extends AskedQuestion = AskedQuestion> {
  readonly key: string;
  readonly question: Q;
  readonly solutionDisplay: SolutionDisplay;
  readonly lesson?: Lesson;
  /** Example id for Example-derived items so callers never parse keys. */
  readonly exampleId?: string;
  /** Kind of Example-derived item so callers never regex-match keys. */
  readonly derivedKind?: DerivedKind;
  readonly passage?: Passage;
  readonly collection?: Collection;
  /** Full-harakat sentence revealed once the Question Attempt is answered. */
  readonly reveal?: string;
  /** Prerequisite Lessons still unfinished; answers are not recorded. */
  readonly early?: readonly Lesson[];
  /** Full Arabic i'rab note displayed with the result. */
  readonly note?: string;
}

// ------------------------------------------------ Question Attempt views

export interface AttemptOptions {
  /** Offer "I don't know" on `choice` questions (Warm-Up). `type` always allows skip. */
  readonly allowSkip?: boolean;
  /** Initial localization; can be changed anytime via `.localize()`. */
  readonly wording?: Explanation;
  /** Deterministic shuffle source for tests. Defaults to `Math.random`. */
  readonly rng?: Rng;
}

export interface AttemptResult {
  readonly correct: boolean;
  readonly skipped: boolean;
  /** Canonical answer string in the active wording (`null` for inline-graded `label`). */
  readonly answer: string | null;
  /**
   * Localized answer for a separate "Answer:" line, or `null` when right,
   * `'inline'`, or `'in-note'`.
   */
  readonly solution: string | null;
  readonly note: string | null;
  /** Localized `why` from the active `Explanation`, only when `note` is absent. */
  readonly why: string | null;
  readonly early: readonly Lesson[];
}

export type ClozePart =
  | { readonly text: string; readonly bold?: true }
  | { readonly blank: number };

export interface ClozeGroup {
  readonly arabic: boolean;
  readonly parts: readonly ClozePart[];
}

interface AttemptCommon<K extends QuestionKind> {
  readonly kind: K;
  /** Which how-to explains it, or `null` where the question explains itself. */
  readonly way: QuestionWay | null;
  readonly item: Item;
  readonly prompt: QuestionPrompt | null;
  /** Active sentence — automatically switches to `item.reveal` once `answered`. */
  readonly sentence: string | null;
  readonly quran: boolean;
  readonly source: string | null;
  readonly answered: boolean;
  readonly canSubmit: boolean;
  readonly result: AttemptResult | null;
  /**
   * Projects this Question Attempt into `explanation` (or back to core Arabic
   * when `undefined`) while preserving shuffle order, cursor, and in-progress
   * or graded selections.
   */
  localize(explanation?: Explanation): QuestionAttempt<K>;
}

export interface ChoiceOptionView {
  readonly index: number;
  readonly text: string;
  readonly correct: boolean;
  readonly picked: boolean;
  readonly state: 'idle' | 'right' | 'wrong';
}

export interface ChoiceAttempt extends AttemptCommon<'choice'> {
  readonly options: readonly ChoiceOptionView[];
  readonly canSkip: boolean;
  pick(slotIndex: number): ChoiceAttempt;
  skip(): ChoiceAttempt;
}

export interface FindWordView {
  readonly index: number;
  readonly text: string;
  readonly about: boolean;
  readonly correct: boolean;
  readonly picked: boolean;
  readonly state: 'idle' | 'right' | 'wrong';
}

export interface FindAttempt extends AttemptCommon<'find'> {
  readonly words: readonly FindWordView[];
  pick(wordIndex: number): FindAttempt;
}

export interface ClozeBlankView {
  readonly index: number;
  readonly text: string | null;
  readonly active: boolean;
  readonly free: boolean;
  readonly state: 'empty' | 'filled' | 'right' | 'wrong';
}

export interface ClozeBankChipView {
  readonly index: number;
  readonly text: string;
  readonly used: boolean;
}

export interface ClozeAttempt extends AttemptCommon<'cloze'> {
  readonly text: string;
  readonly groups: readonly ClozeGroup[];
  readonly blanks: readonly ClozeBlankView[];
  readonly bank: readonly ClozeBankChipView[];
  toggleBank(bankSlot: number): ClozeAttempt;
  clearBlank(blankIndex: number): ClozeAttempt;
  submit(): ClozeAttempt;
}

export interface TypeAttempt extends AttemptCommon<'type'> {
  readonly text: string;
  readonly groups: readonly ClozeGroup[];
  readonly typed: string;
  readonly blankState: 'empty' | 'filled' | 'right' | 'wrong';
  readonly canSkip: boolean;
  setInput(value: string): TypeAttempt;
  submit(): TypeAttempt;
  skip(): TypeAttempt;
}

export type LabelWordView =
  | {
      readonly index: number;
      readonly asked: false;
      readonly text: string;
      readonly role: string | null;
    }
  | {
      readonly index: number;
      readonly asked: true;
      /** Vocalized with `given` while answering, or with `answer` once graded. */
      readonly shownText: string;
      readonly role: string | null;
      readonly given: string | null;
      readonly answer: string;
      readonly active: boolean;
      readonly state: 'pending' | 'right' | 'wrong';
    };

export interface LabelOptionView {
  readonly value: string;
  /** Diacritic glyph (`ـُ`, `ـَ`, `ـِ`, `ـْ`) for `'endings'`, else `null`. */
  readonly mark: string | null;
  readonly selected: boolean;
}

export interface LabelAttempt extends AttemptCommon<'label'> {
  readonly labelKind: 'roles' | 'endings';
  readonly words: readonly LabelWordView[];
  readonly options: readonly LabelOptionView[];
  selectWord(wordIndex: number): LabelAttempt;
  assign(option: string): LabelAttempt;
  submit(): LabelAttempt;
}

export interface NumberItemAttempt extends AttemptCommon<'number'> {
  /** The Tap Build or Spot Error state, whose own taps give the next one for `update()`. */
  readonly number: NumberAttempt;
  update(next: NumberAttempt): NumberItemAttempt;
}

export type AttemptByKind = {
  choice: ChoiceAttempt;
  find: FindAttempt;
  cloze: ClozeAttempt;
  type: TypeAttempt;
  label: LabelAttempt;
  number: NumberItemAttempt;
};

export type QuestionAttempt<K extends QuestionKind = QuestionKind> = AttemptByKind[K];

// ------------------------------------------------ Catalog types

export interface QuestionCurriculum {
  readonly lessons: readonly Lesson[];
  readonly drills: Readonly<Record<Collection, readonly Passage[]>>;
  readonly vocabulary?: readonly VocabWord[];
}

export interface CatalogOptions {
  readonly rng?: Rng;
}

export type KeyTarget =
  | { readonly kind: 'authored'; readonly lessonId: string; readonly questionId: string }
  | { readonly kind: 'drill'; readonly passageId: string; readonly wordIndex: number }
  | { readonly kind: 'number'; readonly presetId: string }
  | { readonly kind: 'warmup'; readonly wordId: string };

export interface DerivedOptions {
  readonly levelOf?: LevelOf;
  readonly rng?: Rng;
}

export interface DrillItemOptions {
  readonly seen: number;
  readonly level?: Fade;
  readonly knownRoles: ReadonlySet<string>;
  readonly early?: readonly Lesson[];
  readonly rng?: Rng;
}

export interface ResolveContext {
  readonly levelOf?: LevelOf;
  readonly seenOf?: (key: string) => number;
  readonly knownRoles?: ReadonlySet<string>;
  readonly rng?: Rng;
}

export interface QuestionCatalog {
  /** Authoritative set of all currently askable persisted keys (replaces `isRetired`). */
  readonly activeKeys: ReadonlySet<string>;
  isActiveKey(key: string): boolean;

  /** Canonical persisted key for an authored, Drill Passage, number, or Warm-Up target. */
  keyOf(target: KeyTarget): string;
  authoredKeys(lessonId: string): readonly string[];
  /** Keys practised outside the quiz that count for the lesson: Drill Passage words, or its numbers. */
  drillKeysForLesson(lessonId: string): readonly string[];

  /** Question generation for Practice Sessions. */
  authored(lesson: Lesson | string): Item[];
  labels(lesson: Lesson | string, options?: { readonly rng?: Rng }): Item<AskedLabel>[];
  derived(lesson: Lesson | string, options?: DerivedOptions): Item[];
  lessonQuiz(lesson: Lesson | string, options?: DerivedOptions): Item[];
  drillItem(
    collection: Collection,
    passage: Passage,
    wordIndex: number,
    options: DrillItemOptions,
  ): Item;
  wordItem(word: VocabWord, locale: Exclude<Locale, 'ar'>, options?: { readonly rng?: Rng }): Item<AskedChoice>;

  /** Resolves any authored, derived, label, Drill Passage, or number key back into an Item. */
  resolve(key: string, context?: ResolveContext): Item | undefined;

  /** Queue helpers using the catalog's RNG by default. */
  shuffle<T>(list: readonly T[], rng?: Rng): T[];
  spread<T extends Item>(items: readonly T[], rng?: Rng): T[];

  /** Markup-stripped plain texts and Arabic words of a Lesson's authored questions. */
  plainTexts(lesson: Lesson | string): readonly string[];
  arabicWords(lesson: Lesson | string): readonly string[];
}
