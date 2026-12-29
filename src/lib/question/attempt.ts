import type { ClozeQuestion, Explanation, FindQuestion, TypeQuestion } from '../../content/types';
import { ENDING_MARKS, type Ending } from '../irab';
import { createNumberAuditAttempt, createNumberBuildAttempt, type NumberAttempt } from '../number-attempt';
import { normalize, toJarr } from '../text';
import { bankOf, clozeGroups, findTokens, parseBlanks, shuffle } from './markup';
import type {
  AskedChoice,
  AskedFind,
  AskedLabel,
  AskedQuestion,
  AttemptOptions,
  AttemptResult,
  ChoiceAttempt,
  ClozeAttempt,
  FindAttempt,
  Item,
  LabelAttempt,
  NumberItemAttempt,
  QuestionAttempt,
  QuestionKind,
  QuestionWay,
  TypeAttempt,
} from './types';

function orderOf(length: number, rng: () => number): number[] {
  return shuffle(Array.from({ length }, (_, i) => i), rng);
}

/** Projects `core` into `explanation` (or returns `core` if absent/mismatched). */
function projectQuestion(core: AskedQuestion, explanation?: Explanation): AskedQuestion {
  const words = explanation?.questions?.[core.id];
  if (!words) return core;
  if (core.type === 'choice') {
    const nextCorrect = words.correct ?? core.correct;
    const nextWrong = words.wrong && words.wrong.length === core.wrong.length ? words.wrong : core.wrong;
    const nextPrompt = words.prompt ? { kind: 'literal' as const, text: words.prompt } : core.prompt;
    return { ...core, prompt: nextPrompt, correct: nextCorrect, wrong: nextWrong };
  }
  if (core.type === 'find') {
    const nextPrompt = words.prompt ? { kind: 'literal' as const, text: words.prompt } : core.prompt;
    return { ...core, prompt: nextPrompt };
  }
  if (core.type === 'cloze') {
    const nextText = words.text ?? core.text;
    const nextExtra = words.extra ?? core.extra;
    const origBlanks = parseBlanks(core.text).blanks;
    const nextBlanks = parseBlanks(nextText).blanks;
    const valid =
      nextBlanks.length === origBlanks.length &&
      nextExtra.length === core.extra.length &&
      nextBlanks.every((b, i) => b.free === origBlanks[i]!.free);
    return valid ? { ...core, text: nextText, extra: nextExtra } : core;
  }
  if (core.type === 'type') {
    const nextText = words.text ?? core.text;
    const origBlanks = parseBlanks(core.text).blanks;
    const nextBlanks = parseBlanks(nextText).blanks;
    return nextBlanks.length === origBlanks.length ? { ...core, text: nextText } : core;
  }
  return core;
}

function projectItem(core: Item, explanation?: Explanation): Item {
  const question = projectQuestion(core.question, explanation);
  return question === core.question ? core : { ...core, question };
}

function wayOf(q: Exclude<AskedQuestion, { type: 'number' }>): QuestionWay {
  return q.type === 'label' ? q.kind : q.type;
}

function buildResult(
  item: Item,
  explanation: Explanation | undefined,
  correct: boolean,
  skipped: boolean,
  answer: string | null,
): AttemptResult {
  const solution = !correct && item.solutionDisplay === 'separate' ? answer : null;
  const note = item.note ?? null;
  const why = !note ? (explanation?.why[item.question.id] ?? null) : null;
  return { correct, skipped, answer, solution, note, why, early: item.early ?? [] };
}

function gradeCloze(q: ClozeQuestion, filled: readonly (string | null)[]): boolean[] {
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

function gradeTyped(q: TypeQuestion, typed: string): boolean {
  const { blanks } = parseBlanks(q.text);
  if (!blanks.length) return false;
  return blanks[0]!.accepted.some((a) => normalize(toJarr(a)) === normalize(toJarr(typed)));
}

// ---------------------------------------------------------------- builders per kind

function makeChoice(
  coreItem: Item,
  order: readonly number[],
  picked: number | null,
  answered: boolean,
  skipped: boolean,
  allowSkip: boolean,
  wording?: Explanation,
): ChoiceAttempt {
  const item = projectItem(coreItem, wording);
  const q = item.question as AskedChoice;
  const canonical = [q.correct, ...q.wrong];
  const options = order.map((origIdx, index) => {
    const correct = origIdx === 0;
    const isPicked = picked === index;
    const state: 'idle' | 'right' | 'wrong' = !answered ? 'idle' : correct ? 'right' : isPicked ? 'wrong' : 'idle';
    return { index, text: canonical[origIdx]!, correct, picked: isPicked, state };
  });
  const correct = answered && !skipped && picked !== null && order[picked] === 0;
  const result = answered ? buildResult(item, wording, correct, skipped, q.correct) : null;

  const self: ChoiceAttempt = {
    kind: 'choice',
    way: 'choice',
    item,
    prompt: q.prompt,
    sentence: (answered && item.reveal) || q.sentence || null,
    quran: item.collection === 'quran',
    source: item.passage?.source ?? null,
    answered,
    canSubmit: false,
    canSkip: allowSkip && !answered,
    result,
    options,
    pick(slotIndex: number) {
      if (answered || slotIndex < 0 || slotIndex >= order.length) return self;
      return makeChoice(coreItem, order, slotIndex, true, false, allowSkip, wording);
    },
    skip() {
      if (answered || !allowSkip) return self;
      return makeChoice(coreItem, order, null, true, true, allowSkip, wording);
    },
    localize(next?: Explanation) {
      return makeChoice(coreItem, order, picked, answered, skipped, allowSkip, next);
    },
  };
  return self;
}

function makeFind(
  coreItem: Item,
  picked: number | null,
  answered: boolean,
  wording?: Explanation,
): FindAttempt {
  const item = projectItem(coreItem, wording);
  const q = item.question as AskedFind;
  const activeSentence = (answered && item.reveal) || q.sentence;
  const tokens = findTokens({ sentence: activeSentence });
  const words = tokens.map((tok, index) => {
    const isPicked = picked === index;
    const state: 'idle' | 'right' | 'wrong' = !answered ? 'idle' : tok.correct ? 'right' : isPicked ? 'wrong' : 'idle';
    return { index, text: tok.text, about: tok.about, correct: tok.correct, picked: isPicked, state };
  });
  const answer = tokens.find((t) => t.correct)?.text ?? null;
  const correct = answered && picked !== null && Boolean(tokens[picked]?.correct);
  const result = answered ? buildResult(item, wording, correct, false, answer) : null;

  const self: FindAttempt = {
    kind: 'find',
    way: 'find',
    item,
    prompt: q.prompt,
    sentence: activeSentence,
    quran: item.collection === 'quran',
    source: item.passage?.source ?? null,
    answered,
    canSubmit: false,
    result,
    words,
    pick(wordIndex: number) {
      if (answered) return self;
      const target = tokens[wordIndex];
      if (!target || target.about) return self;
      return makeFind(coreItem, wordIndex, true, wording);
    },
    localize(next?: Explanation) {
      return makeFind(coreItem, picked, answered, next);
    },
  };
  return self;
}

function makeCloze(
  coreItem: Item,
  bankOrder: readonly number[],
  placed: readonly (number | null)[],
  marks: readonly boolean[] | null,
  wording?: Explanation,
): ClozeAttempt {
  const item = projectItem(coreItem, wording);
  const q = item.question as ClozeQuestion;
  const { blanks: parsedBlanks } = parseBlanks(q.text);
  const groups = clozeGroups(q.text);
  const canonicalBank = bankOf(q);
  const bankTexts = bankOrder.map((orig) => canonicalBank[orig]!);
  const answered = marks !== null;
  const nextBlank = answered ? -1 : placed.indexOf(null);

  const blanks = parsedBlanks.map((b, index) => {
    const slot = placed[index] ?? null;
    const text = slot === null ? null : (bankTexts[slot] ?? null);
    const state: 'empty' | 'filled' | 'right' | 'wrong' = answered
      ? marks[index]
        ? 'right'
        : 'wrong'
      : slot === null
        ? 'empty'
        : 'filled';
    return { index, text, active: index === nextBlank, free: b.free, state };
  });

  const bank = bankTexts.map((text, index) => ({
    index,
    text,
    used: placed.includes(index),
  }));

  const answer = parsedBlanks.map((b) => b.accepted[0]!).join('، ');
  const correct = answered && marks.every(Boolean);
  const result = answered ? buildResult(item, wording, correct, false, answer) : null;

  const self: ClozeAttempt = {
    kind: 'cloze',
    way: 'cloze',
    item,
    prompt: null,
    sentence: (answered && item.reveal) || q.sentence || null,
    quran: item.collection === 'quran',
    source: item.passage?.source ?? null,
    answered,
    canSubmit: !answered && parsedBlanks.length > 0 && !placed.includes(null),
    result,
    text: q.text,
    groups,
    blanks,
    bank,
    toggleBank(bankSlot: number) {
      if (answered || bankSlot < 0 || bankSlot >= bankOrder.length) return self;
      const next = [...placed];
      const existing = next.indexOf(bankSlot);
      if (existing >= 0) {
        next[existing] = null;
      } else {
        const free = next.indexOf(null);
        if (free < 0) return self;
        next[free] = bankSlot;
      }
      return makeCloze(coreItem, bankOrder, next, null, wording);
    },
    clearBlank(blankIndex: number) {
      if (answered || blankIndex < 0 || blankIndex >= placed.length || placed[blankIndex] === null) return self;
      const next = [...placed];
      next[blankIndex] = null;
      return makeCloze(coreItem, bankOrder, next, null, wording);
    },
    submit() {
      if (answered || placed.includes(null) || !parsedBlanks.length) return self;
      // Grade against the active localized wording (same canonical slot order in all locales).
      const filled = placed.map((slot) => (slot === null ? null : bankTexts[slot]!));
      return makeCloze(coreItem, bankOrder, placed, gradeCloze(q, filled), wording);
    },
    localize(next?: Explanation) {
      return makeCloze(coreItem, bankOrder, placed, marks, next);
    },
  };
  return self;
}

function makeType(
  coreItem: Item,
  typed: string,
  answered: boolean,
  correct: boolean,
  skipped: boolean,
  wording?: Explanation,
): TypeAttempt {
  const item = projectItem(coreItem, wording);
  const q = item.question as TypeQuestion;
  const { blanks } = parseBlanks(q.text);
  const groups = clozeGroups(q.text);
  const answer = blanks[0]?.accepted[0] ?? null;
  const blankState: 'empty' | 'filled' | 'right' | 'wrong' = answered
    ? correct
      ? 'right'
      : 'wrong'
    : typed
      ? 'filled'
      : 'empty';
  const result = answered ? buildResult(item, wording, correct, skipped, answer) : null;

  const self: TypeAttempt = {
    kind: 'type',
    way: 'type',
    item,
    prompt: null,
    sentence: null,
    quran: false,
    source: null,
    answered,
    canSubmit: !answered && blanks.length > 0 && Boolean(typed.trim()),
    canSkip: !answered,
    result,
    text: q.text,
    groups,
    typed,
    blankState,
    setInput(value: string) {
      if (answered || value === typed) return self;
      return makeType(coreItem, value, false, false, false, wording);
    },
    submit() {
      if (answered || !blanks.length || !typed.trim()) return self;
      return makeType(coreItem, typed, true, gradeTyped(q, typed), false, wording);
    },
    skip() {
      if (answered) return self;
      return makeType(coreItem, typed, true, false, true, wording);
    },
    localize(next?: Explanation) {
      return makeType(coreItem, typed, answered, correct, skipped, next);
    },
  };
  return self;
}

function makeLabel(
  coreItem: Item,
  asked: readonly number[],
  given: readonly (string | null)[],
  cursor: number,
  marks: readonly boolean[] | null,
  wording?: Explanation,
): LabelAttempt {
  const item = projectItem(coreItem, wording);
  const q = item.question as AskedLabel;
  const answered = marks !== null;

  const words = q.words.map((w, index) => {
    if (w.answer === undefined) {
      return { index, asked: false as const, text: w.text, role: w.role ?? null };
    }
    const chosen = given[index] ?? null;
    const shownText = w.forms?.[(answered ? w.answer : chosen) ?? ''] ?? w.text;
    const state: 'pending' | 'right' | 'wrong' = !answered ? 'pending' : marks[index] ? 'right' : 'wrong';
    return {
      index,
      asked: true as const,
      shownText,
      role: w.role ?? null,
      given: chosen,
      answer: w.answer,
      active: !answered && index === cursor,
      state,
    };
  });

  const options = q.options.map((value) => ({
    value,
    mark: q.kind === 'endings' ? `ـ${ENDING_MARKS[value as Ending][0]}` : null,
    selected: !answered && cursor >= 0 && given[cursor] === value,
  }));

  const full = asked.length > 0 && asked.every((i) => given[i] !== null);
  const correct = answered && marks.every(Boolean);
  const result = answered ? buildResult(item, wording, correct, false, null) : null;

  const self: LabelAttempt = {
    kind: 'label',
    way: wayOf(q),
    labelKind: q.kind,
    item,
    prompt: q.prompt,
    sentence: null,
    quran: false,
    source: null,
    answered,
    canSubmit: !answered && full,
    result,
    words,
    options,
    selectWord(wordIndex: number) {
      if (answered || !asked.includes(wordIndex) || wordIndex === cursor) return self;
      return makeLabel(coreItem, asked, given, wordIndex, null, wording);
    },
    assign(option: string) {
      if (answered || cursor < 0 || !q.options.includes(option)) return self;
      const nextGiven = [...given];
      nextGiven[cursor] = option;
      const nextCursor =
        [...asked.filter((i) => i > cursor), ...asked].find((i) => nextGiven[i] === null) ?? cursor;
      return makeLabel(coreItem, asked, nextGiven, nextCursor, null, wording);
    },
    submit() {
      if (answered || !full) return self;
      const graded = q.words.map((w, i) => w.answer === undefined || given[i] === w.answer);
      return makeLabel(coreItem, asked, given, cursor, graded, wording);
    },
    localize(next?: Explanation) {
      return makeLabel(coreItem, asked, given, cursor, marks, next);
    },
  };
  return self;
}

/** A number has no wording of its own to localize: its prompt is made where it is shown. */
function makeNumber(item: Item, number: NumberAttempt, wording?: Explanation): NumberItemAttempt {
  const answered = number.kind === 'build' ? number.finished : number.resolved;
  const self: NumberItemAttempt = {
    kind: 'number',
    way: null,
    item,
    prompt: null,
    sentence: null,
    quran: false,
    source: null,
    answered,
    canSubmit: false,
    result: answered ? buildResult(item, wording, !number.missed, false, null) : null,
    number,
    update: (next) => (next === number ? self : makeNumber(item, next, wording)),
    localize: (next) => (next === wording ? self : makeNumber(item, number, next)),
  };
  return self;
}

/** Starts an immutable Question Attempt with stable shuffle order across Help Language toggles. */
export function createAttempt<Q extends AskedQuestion>(
  item: Item<Q>,
  options: AttemptOptions = {},
): QuestionAttempt<Q['type']> {
  const rng = options.rng ?? Math.random;
  const q = item.question;
  switch (q.type) {
    case 'choice':
      return makeChoice(item, orderOf(1 + q.wrong.length, rng), null, false, false, Boolean(options.allowSkip), options.wording) as QuestionAttempt<Q['type']>;
    case 'find':
      return makeFind(item, null, false, options.wording) as QuestionAttempt<Q['type']>;
    case 'cloze': {
      const blanks = parseBlanks(q.text).blanks;
      const bankLen = blanks.length + q.extra.length;
      return makeCloze(item, orderOf(bankLen, rng), blanks.map(() => null), null, options.wording) as QuestionAttempt<Q['type']>;
    }
    case 'type':
      return makeType(item, '', false, false, false, options.wording) as QuestionAttempt<Q['type']>;
    case 'number': {
      const number =
        q.form === 'build'
          ? createNumberBuildAttempt(q.preset, rng)
          : createNumberAuditAttempt(q.preset, { clean: q.clean, rng });
      return makeNumber(item, number, options.wording) as QuestionAttempt<Q['type']>;
    }
    case 'label': {
      const asked = q.words.flatMap((w, i) => (w.answer === undefined ? [] : [i]));
      return makeLabel(item, asked, q.words.map(() => null), asked[0] ?? -1, null, options.wording) as QuestionAttempt<Q['type']>;
    }
  }
}

export type { QuestionKind };
