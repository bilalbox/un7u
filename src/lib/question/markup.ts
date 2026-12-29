import type { ClozeQuestion, FindQuestion, Question, Word } from '../../content/types';
import { fadeWord, type Fade } from '../irab';
import { bare, mixed } from '../text';
import type { AskedFind, AskedQuestion, ClozeGroup, ClozePart, Item, Rng } from './types';

export const STAR: [string, string] = ['*', '*'];
export const ABOUT: [string, string] = ['[', ']'];

export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Shuffles, then keeps the same type from coming twice in a row where possible. */
export function spread<T extends Item>(items: readonly T[], rng: Rng = Math.random): T[] {
  const rest = shuffle(items, rng);
  const out: T[] = [];
  while (rest.length) {
    const last = out.at(-1)?.question.type;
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

export interface Blank {
  readonly accepted: readonly string[];
  /** Interchangeable with the other `free` blanks of the question. */
  readonly free: boolean;
}

export function parseBlanks(text: string): { parts: ClozePart[]; blanks: Blank[] } {
  const parts: ClozePart[] = [];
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
export function clozeGroups(text: string): ClozeGroup[] {
  const { parts } = parseBlanks(text);
  const coded = parts.map((p) => ('text' in p ? p.text : String.fromCharCode(0xe000 + p.blank))).join('');
  return mixed(coded).map(({ arabic, runs }) => ({
    arabic,
    parts: runs.flatMap(({ text: runText, bold }) =>
      runText
        .split(/([\ue000-\uf8ff])/)
        .filter(Boolean)
        .map((t): ClozePart => {
          const code = t.charCodeAt(0);
          if (code >= 0xe000 && code <= 0xf8ff) return { blank: code - 0xe000 };
          return bold ? { text: t, bold: true } : { text: t };
        }),
    ),
  }));
}

export function bankOf(q: ClozeQuestion): string[] {
  return [...parseBlanks(q.text).blanks.map((b) => b.accepted[0]!), ...q.extra];
}

export interface FindToken {
  readonly text: string;
  readonly correct: boolean;
  readonly about: boolean;
}

/** The words of a "tap the word" sentence; exactly one is correct. */
export function findTokens(q: Pick<FindQuestion, 'sentence'>): FindToken[] {
  return q.sentence
    .split(/(\*[^*]+\*)|\s+/)
    .filter((w): w is string => Boolean(w))
    .map((w) =>
      w.startsWith('*')
        ? { text: w.slice(1, -1), correct: true, about: false }
        : w.startsWith('[')
          ? { text: w.slice(1, -1), correct: false, about: true }
          : { text: w, correct: false, about: false },
    );
}

const line = (texts: string[], marks: Record<number, [string, string]>): string =>
  texts.map((t, i) => (marks[i] ? marks[i][0] + t + marks[i][1] : t)).join(' ');

/** The sentence as asked (marks faded) and as revealed after the answer. */
export function sentences(words: readonly Word[], level: Fade, marks: Record<number, [string, string]>) {
  return {
    sentence: line(words.map((w) => fadeWord(w, level)), marks),
    reveal: line(words.map((w) => w.text), marks),
  };
}

export const noteOf = (word: Pick<Word, 'text' | 'irab'>): string => `**${word.text}**: ${word.irab}`;

/** "Which word governs this one?", if exactly one word of the sentence does. */
export function governor(words: readonly Word[], n: number, level: Fade): { question: AskedFind; reveal: string } | null {
  const by = words[n]!.by;
  if (by === undefined) return null;
  if (words.filter((w) => bare(w.text) === bare(words[by]!.text)).length > 1) return null;
  const { sentence, reveal } = sentences(words, level, { [n]: ABOUT, [by]: STAR });
  return { question: { id: 'by', type: 'find', prompt: { kind: 'key', key: 'governor' }, sentence }, reveal };
}

/** Strips question-markup delimiters (`*…*`, `[…]`, `{…}`, `{^…}`, `**…**`). */
const stripMarkup = (s: string): string => s.replace(/[{}*[\]^]/g, '');

/** Markup-free raw texts of an authored or asked question (for search gating and vocab audits). */
export function questionPlainTexts(q: Question | AskedQuestion): string[] {
  if (q.type === 'choice') {
    const prompt = typeof q.prompt === 'string' ? q.prompt : q.prompt.kind === 'literal' ? q.prompt.text : '';
    return [prompt, q.sentence ?? '', q.correct, ...q.wrong].map(stripMarkup);
  }
  if (q.type === 'find') return [stripMarkup(q.sentence)];
  if (q.type === 'cloze' || q.type === 'type') return [stripMarkup(q.text)];
  // A number is made, not quoted.
  if (q.type === 'number') return [];
  return q.words.map((w) => w.text);
}
