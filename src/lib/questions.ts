import type {
  ChoiceQuestion,
  ClozeQuestion,
  Collection,
  Explanation,
  FindQuestion,
  LabelQuestion,
  Lesson,
  Passage,
  TypeQuestion,
  Word,
} from '../content/types';
import { ui } from '../ui';
import { endingsQuestion, rolesQuestion } from './labels';
import { fadeWord, type Fade } from './harakat';
import { bare, normalize, mixed, toJarr } from './text';

/**
 * What is asked. Questions built by the app give a function, so that their wording
 * follows the language of the page after they are made.
 */
export type Prompt = string | (() => string);
export const say = (prompt: Prompt): string => (typeof prompt === 'string' ? prompt : prompt());

type Asked<T> = Omit<T, 'prompt'> & { prompt: Prompt };
export type AskedChoice = Asked<ChoiceQuestion>;
export type AskedFind = Asked<FindQuestion>;
export type AskedLabel = Asked<LabelQuestion>;
export type AskedQuestion = AskedChoice | AskedFind | AskedLabel | ClozeQuestion | TypeQuestion;

/** A question as it is asked: tied to its lesson, with a key for progress. */
export interface Item {
  key: string;
  question: AskedQuestion;
  lesson?: Lesson;
  /** Drill passage the question is about. */
  passage?: Passage;
  collection?: Collection;
  /** The sentence with all its marks, shown once the question is answered. */
  reveal?: string;
  /** Lessons to complete before this is asked in earnest: the answer is not recorded. */
  early?: Lesson[];
  /** Shown with the result: the full i'rab of the word asked about. */
  note?: string;
}

export function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

// ---------------------------------------------------------------- blanks

export type Part = { text: string; bold?: true } | { blank: number };
export interface Blank {
  accepted: string[];
  /** Interchangeable with the other `free` blanks of the question. */
  free: boolean;
}

export function parseBlanks(text: string): { parts: Part[]; blanks: Blank[] } {
  const parts: Part[] = [];
  const blanks: Blank[] = [];
  for (const piece of text.split(/(\{[^}]+\})/)) {
    if (!piece) continue;
    if (piece.startsWith('{')) {
      const free = piece[1] === '^';
      parts.push({ blank: blanks.length });
      blanks.push({ accepted: piece.slice(free ? 2 : 1, -1).split('/'), free });
    } else {
      parts.push({ text: piece });
    }
  }
  return { parts, blanks };
}

/**
 * The parts of a text with blanks, grouped into Arabic and other pieces, so that
 * an Arabic phrase with a blank in it stays together inside another language.
 */
export function clozeGroups(text: string): { arabic: boolean; parts: Part[] }[] {
  const { parts } = parseBlanks(text);
  const coded = parts.map((p) => ('text' in p ? p.text : String.fromCharCode(0xe000 + p.blank))).join('');
  return mixed(coded).map(({ arabic, runs }) => ({
    arabic,
    parts: runs.flatMap(({ text, bold }) =>
      text
        .split(/([\ue000-\uf8ff])/)
        .filter(Boolean)
        .map((t): Part => {
          const code = t.charCodeAt(0);
          if (code >= 0xe000 && code <= 0xf8ff) return { blank: code - 0xe000 };
          return bold ? { text: t, bold: true } : { text: t };
        }),
    ),
  }));
}

/** The question in the learner's language, where that language rewords it. */
export function localize(item: Item, content: Explanation): Item {
  const words = content.questions?.[item.question.id];
  return words ? { ...item, question: { ...item.question, ...words } as AskedQuestion } : item;
}

/** The words of the bank, in the same order in every language: right ones first. Shuffle before showing. */
export function bank(q: ClozeQuestion): string[] {
  return [...parseBlanks(q.text).blanks.map((b) => b.accepted[0]!), ...q.extra];
}

/** The choices, in the same order in every language: the right one first. Shuffle before showing. */
export const choices = (q: AskedChoice): Choice[] =>
  [q.correct, ...q.wrong].map((text, i) => ({ text, correct: i === 0 }));

/** Which blanks are right, given the word put in each. */
export function checkCloze(q: ClozeQuestion, filled: (string | null)[]): boolean[] {
  const { blanks } = parseBlanks(q.text);
  const pool = blanks.filter((b) => b.free).map((b) => b.accepted[0]!);
  return blanks.map((b, i) => {
    const word = filled[i];
    if (!word) return false;
    if (!b.free) return word === b.accepted[0];
    const at = pool.indexOf(word);
    if (at < 0) return false;
    pool.splice(at, 1);
    return true;
  });
}

/** Either term, خفض or جر, is right whichever one the learner reads. */
export function checkTyped(q: TypeQuestion, typed: string): boolean {
  const { blanks } = parseBlanks(q.text);
  return blanks[0]!.accepted.some((a) => normalize(toJarr(a)) === normalize(toJarr(typed)));
}

export interface Choice {
  text: string;
  correct: boolean;
  /** The word asked about; shown, not offered. */
  about?: boolean;
}

/** The words of a "tap the word" sentence; exactly one is correct. */
export function findWords(q: Pick<FindQuestion, 'sentence'>): Choice[] {
  return q.sentence
    .split(/(\*[^*]+\*)|\s+/)
    .filter((w): w is string => Boolean(w))
    .map((w) =>
      w.startsWith('*')
        ? { text: w.slice(1, -1), correct: true }
        : w.startsWith('[')
          ? { text: w.slice(1, -1), correct: false, about: true }
          : { text: w, correct: false },
    );
}

// ------------------------------------------------- questions from examples

/** Sentence markup with word `asked` marked by `around`. */
const line = (texts: string[], marks: Record<number, [string, string]>): string =>
  texts.map((t, i) => (marks[i] ? marks[i][0] + t + marks[i][1] : t)).join(' ');

export const STAR: [string, string] = ['*', '*'];
const ABOUT: [string, string] = ['[', ']'];

/** The sentence as asked (marks faded) and as revealed after the answer. */
export function sentences(words: Word[], level: Fade, marks: Record<number, [string, string]>) {
  return {
    sentence: line(words.map((w) => fadeWord(w, level)), marks),
    reveal: line(words.map((w) => w.text), marks),
  };
}

export const noteOf = (word: Word): string => `**${word.text}**: ${word.irab}`;

/** "Which word governs this one?", if exactly one word of the sentence does. */
export function governor(words: Word[], n: number, level: Fade): { question: AskedFind; reveal: string } | null {
  const by = words[n]!.by;
  if (by === undefined) return null;
  // Tapping one of two identical words would be a guess.
  if (words.filter((w) => bare(w.text) === bare(words[by]!.text)).length > 1) return null;
  const { sentence, reveal } = sentences(words, level, { [n]: ABOUT, [by]: STAR });
  return { question: { id: 'by', type: 'find', prompt: () => ui.prompts.governor, sentence }, reveal };
}

type LevelOf = (key: string) => Fade;
const plain: LevelOf = () => 0;

/**
 * Extra i'rab practice built from a lesson's examples: "what is the i'rab of
 * this word?", "which word has this i'rab?" and "what governs it?". Every wrong
 * i'rab offered belongs to another word of the same sentence, so it is wrong by
 * construction.
 */
export function derived(lesson: Lesson, levelOf: LevelOf = plain): Item[] {
  const items: Item[] = labels(lesson);
  if (lesson.early) return items;
  const add = (key: string, word: Word, reveal: string, question: AskedChoice | AskedFind) =>
    items.push({ key: `${lesson.id}/${key}`, lesson, note: noteOf(word), reveal, question: { ...question, id: key } });

  for (const example of lesson.examples) {
    const { words } = example;
    // An i'rab with ":" names parts of the word and would give the answer away.
    const usable = words.filter((w) => !w.irab.includes(':') && !leaks(w.irab, example));
    const distinct = new Set(usable.map((w) => w.irab)).size === usable.length;
    const repeats = new Set(words.map((w) => w.text)).size !== words.length;

    for (const [n, word] of words.entries()) {
      if (!word.focus) continue;
      const id = `${example.id}-${n}`;

      if (usable.includes(word) && usable.length >= 3 && distinct && !repeats) {
        const a = sentences(words, levelOf(`${lesson.id}/${id}-irab`), { [n]: STAR });
        add(`${id}-irab`, word, a.reveal, {
          id: '',
          type: 'choice',
          prompt: () => ui.prompts.irab,
          sentence: a.sentence,
          correct: word.irab,
          wrong: usable.filter((w) => w !== word).map((w) => w.irab).slice(0, 3),
        });
        const b = sentences(words, levelOf(`${lesson.id}/${id}-word`), { [n]: STAR });
        add(`${id}-word`, word, b.reveal, {
          id: '',
          type: 'find',
          prompt: () => ui.prompts.findIrab(word.irab),
          sentence: b.sentence,
        });
      }

      const g = words.length >= 3 && governor(words, n, levelOf(`${lesson.id}/${id}-by`));
      if (g) add(`${id}-by`, word, g.reveal, g.question);
    }
  }
  return items;
}

/** Questions about each whole example: the role of every word, and the ending of every word that has one. */
export function labels(lesson: Lesson): Item[] {
  return lesson.examples.flatMap((example) =>
    [rolesQuestion(lesson, example), endingsQuestion(lesson, example)].flatMap((q): Item[] => {
      if (!q) return [];
      const id = `${example.id}-${q.kind}`;
      const note = example.words.filter((_, n) => q.words[n]!.answer).map(noteOf).join('\n');
      return [{ key: `${lesson.id}/${id}`, lesson, note, question: { ...q, id } }];
    }),
  );
}

/** The i'rab quotes a word of the sentence, such as «لم». */
function leaks(irab: string, example: Lesson['examples'][number]): boolean {
  return example.words.some((w) => bare(irab).includes(`«${bare(w.text)}»`));
}

// --------------------------------------------------------------- sessions

export const authored = (lesson: Lesson): Item[] =>
  lesson.questions.map((question) => ({ key: `${lesson.id}/${question.id}`, lesson, question }));

/**
 * A lesson quiz: every written question, and from the examples one question on
 * i'rab, one on the governor, one on the roles of a sentence and one on its endings.
 */
export function lessonQuiz(lesson: Lesson, levelOf?: LevelOf): Item[] {
  const extra = shuffle(derived(lesson, levelOf));
  const one = (kind: RegExp) => extra.filter((i) => kind.test(i.key)).slice(0, 1);
  return spread([
    ...authored(lesson),
    ...one(/-(irab|word)$/),
    ...one(/-by$/),
    ...one(/-roles$/),
    ...one(/-endings$/),
  ]);
}

/** Shuffles, then keeps the same type from coming twice in a row where possible. */
export function spread(items: Item[]): Item[] {
  const rest = shuffle(items);
  const out: Item[] = [];
  while (rest.length) {
    const last = out.at(-1)?.question.type;
    // Taking from the most frequent remaining type avoids a run at the end.
    const count = (t: string) => rest.filter((r) => r.question.type === t).length;
    let pick = 0;
    let score = -1;
    rest.forEach((r, i) => {
      const s = r.question.type === last ? 0 : count(r.question.type);
      if (s > score) [pick, score] = [i, s];
    });
    out.push(...rest.splice(pick, 1));
  }
  return out;
}

/** A lesson question by its key, for review. */
export function findItem(
  key: string,
  lookup: (id: string) => Lesson | undefined,
  levelOf?: LevelOf,
): Item | undefined {
  const lesson = lookup(key.split('/')[0] ?? '');
  if (!lesson) return undefined;
  return (
    authored(lesson).find((i) => i.key === key) ?? derived(lesson, levelOf).find((i) => i.key === key)
  );
}
