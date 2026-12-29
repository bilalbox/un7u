/**
 * Two kinds of files describe a lesson:
 *
 * - `core.json`: Arabic only. Examples, i'rab, questions and terminology.
 * - `<locale>.json`: the explanations, one file per language (`ar.json`, `en.json`,
 *   `id.json`). See README for how to add one.
 */

import type { State } from '../lib/irab';

export type Locale = 'ar' | 'en' | 'id';

/** Canonical non-Arabic glossary keyed by Arabic grammar term (Kufan `خفض` keys). */
export type Glossary = Readonly<Record<string, Readonly<Record<Exclude<Locale, 'ar'>, string>>>>;

/** What lesson and unit titles mean, shown below the Arabic; by lesson id and unit number. */
export type TitleGlosses = Readonly<
  Record<'units' | 'lessons', Readonly<Record<string, Readonly<Record<Exclude<Locale, 'ar'>, string>>>>>
>;

/** Full-verse, full-hadith, or full-saying translations keyed by `Passage.id`. */
export type DrillTranslations = Readonly<Record<string, string>>;

export interface Word {
  text: string;
  /** Full i'rab of the word as it is taught. */
  irab: string;
  /**
   * Teaching breakdown, required on every lesson `Example` word (`tests/content.test.ts`)
   * and omitted on `DrillWord`. The ending is the exact suffix to highlight.
   */
  guide?: [role: string, status: string, marker: string, ending: string] | [role: string];
  /** The word is the point of the example (a word the lesson is about). */
  focus?: boolean;
  /** Index of the word that governs it (العامل), where one word does. */
  by?: number;
}

/** A word, a part of a word, or a hidden word in a syntax tree. */
export interface TreeNode {
  text: string;
  /** Index of the example's word it is, or is part of. */
  word?: number;
  /** Its kind, such as "فعل ماضٍ", or the category the lesson is about. */
  tag: string;
  /** What the lesson adds: its sign, its state, or its place in the sentence. */
  sign?: string;
  /** Colours the sign, where it is a sign of i'rab. */
  state?: State;
  /** Understood, not said: "(هُوَ)". */
  hidden?: boolean;
}

/**
 * The part of the sentence that shows the lesson's point, not its full parse.
 * An arc goes from a word to the word it depends on, and names the relation.
 */
export interface SyntaxTree {
  nodes: TreeNode[];
  arcs: { from: number; to: number; label: string; state?: State }[];
  /** Phrases and clauses, by first and last node. */
  groups?: { from: number; to: number; label: string }[];
}

export interface Example {
  id: string;
  words: Word[];
  /** Set for a quotation, such as "الكوثر ١". */
  source?: string;
  /** Closing Qur'an/Hadith showcase example: excluded from derived quiz questions. */
  closing?: boolean;
  tree: SyntaxTree;
}

/** A word of a drill passage. Words without a role are shown but not asked. */
export interface DrillWord extends Word {
  /** Its place in the sentence; `verb` for a past or imperative verb. */
  role?: string;
  /** Lessons to complete before the word is asked. */
  needs?: string[];
}

/** A verse, hadith or saying with the i'rab of every word. Arabic only. */
export interface Passage {
  /** Stable: saved progress refers to it. */
  id: string;
  source: string;
  words: DrillWord[];
}

export type Collection = 'quran' | 'hadith' | 'hikam';

interface QuestionBase {
  /** Stable: saved progress and translations refer to it. Never renumber. */
  id: string;
  /** Optional sentence. `*…*` marks the word asked about, `*...*` a gap. */
  sentence?: string;
}

/** Multiple choice. */
export interface ChoiceQuestion extends QuestionBase {
  type: 'choice';
  prompt: string;
  correct: string;
  wrong: string[];
}

/**
 * Tap the right word in the sentence; `*…*` marks the answer. A word written
 * `[…]` is the one asked about: it is underlined and cannot be tapped.
 */
export interface FindQuestion extends QuestionBase {
  type: 'find';
  prompt: string;
  sentence: string;
}

/**
 * Fill the blanks from a word bank. Blanks are written `{answer}`.
 * Blanks written `{^answer}` may be filled in any order among themselves.
 */
export interface ClozeQuestion extends QuestionBase {
  type: 'cloze';
  text: string;
  /** Extra words in the bank that fit no blank. */
  extra: string[];
}

/** Type the missing word. One blank: `{answer/other accepted answer}`. */
export interface TypeQuestion extends QuestionBase {
  type: 'type';
  text: string;
}

export type Question = ChoiceQuestion | FindQuestion | ClozeQuestion | TypeQuestion;

export interface LabelWord {
  /** The word; without its ending if that is what is asked. */
  text: string;
  /** The option that is right for it. Left out for a word that is shown but not asked. */
  answer?: string;
  /** What the word does in the sentence, shown below it when endings are asked. */
  role?: string;
  /** The word as it is written with each option. */
  forms?: Record<string, string>;
}

/** Give each word of a sentence its role or its ending. Built from the examples, never written by hand. */
export interface LabelQuestion {
  id: string;
  type: 'label';
  kind: 'roles' | 'endings';
  prompt: string;
  sentence?: undefined;
  words: LabelWord[];
  /** An option may be right for more than one word. */
  options: string[];
}

/** Fields of a question that a language may reword; blanks keep their answers. */
export type QuestionWording = Partial<
  Pick<ChoiceQuestion, 'prompt' | 'correct' | 'wrong'> & Pick<ClozeQuestion, 'text' | 'extra'>
>;

export interface Lesson {
  id: string;
  unit: number;
  title: string;
  /** The classical passage the lesson explains, if any. */
  matn?: string;
  /** Book the passage is from; the Ajurrumiyyah when left out. */
  matnSource?: string;
  /** Comes before i'rab is taught: no i'rab questions are built from its examples. */
  early?: boolean;
  /** Shows the examples before the rule, each with a question to think about. */
  examplesFirst?: boolean;
  /** Includes the interactive Number Composer step before the summary. */
  composer?: boolean;
  /** Ordered Arabic grammar terms from `glossary.json` taught in this lesson. */
  terms?: string[];
  examples: Example[];
  questions: Question[];
}

/** A word taught in the warm-up of the lesson that uses it first. */
export interface VocabWord {
  /** Stable: saved progress refers to it. */
  id: string;
  /** The lesson whose warm-up asks it. */
  lesson: string;
  /** Wrong meanings offered with it come from words of the same kind. */
  kind: 'noun' | 'verb' | 'adjective';
  /** As it is shown: no "ال" and no case ending. */
  text: string;
  /** Other forms the lessons use, without vowel marks. */
  forms?: string[];
  meaning: Record<Exclude<Locale, 'ar'>, string>;
}

export interface Branch {
  text: string;
  note?: string;
  children?: Branch[];
}

/** A piece of the summary that ends a lesson. Cells may use `**…**`. */
export type SummaryBlock =
  | { table: { head: string[]; rows: string[][] } }
  | { diagram: Branch }
  | { points: string[] };

/** `**…**` marks a term or an example word; a new line starts a list item. */
export interface Explanation {
  goal: string;
  cards: { title: string; body: string }[];
  /** The matn in this language, terms left in Arabic. Left out of `ar.json`. */
  matn?: string;
  /** One line for a matn that seems to disagree with the lesson. */
  matnNote?: string;
  summary: SummaryBlock[];
  /**
   * The meaning of each word of each example, by example id: one gloss per word,
   * in the order of the words. Left out of `ar.json`.
   */
  glosses?: Record<string, string[]>;
  /** Natural sentence translations by example id, distinct from word glosses. */
  translations?: Record<string, string>;
  /**
   * Optional per-lesson overrides for `early: true` Unit 1 lessons where beginner
   * wording differs from `glossary.json`.
   */
  glossary?: Record<string, string>;
  /** What to look for in an example, by example id; for `examplesFirst`. */
  notice?: Record<string, string>;
  /**
   * Questions localized for this language, by question id. Non-Arabic locale files
   * include an entry for every question id (`tests/content.test.ts`); terms, examples,
   * and i'rab stay in Arabic.
   */
  questions?: Record<string, QuestionWording>;
  /** Why the answer is right, by question id. */
  why: Record<string, string>;
}
