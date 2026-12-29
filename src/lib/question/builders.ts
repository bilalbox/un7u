import type {
  ClozeQuestion,
  Collection,
  DrillWord,
  Example,
  LabelWord,
  Lesson,
  Locale,
  Passage,
  Question,
  VocabWord,
  Word,
} from '../../content/types';
import { ENDINGS, analyze, fadeWord, type Fade } from '../irab';
import {
  NUMBER_QUIZ_DRILLS,
  NUMBERS_LESSON_ID,
  numberKey,
  type NumberDrillPreset,
  type NumberQuestionKind,
} from '../number-attempt';
import { composeNumber } from '../numbers';
import { cleanRounds } from '../spot-error';
import { bare } from '../text';
import { STAR, governor, noteOf, sentences, shuffle, spread } from './markup';
import type {
  AskedChoice,
  AskedFind,
  AskedLabel,
  AskedNumber,
  AskedQuestion,
  DerivedKind,
  DrillItemOptions,
  Item,
  LevelOf,
  Rng,
  SolutionDisplay,
} from './types';

// ---------------------------------------------------------------- keys

export const authoredKey = (lessonId: string, questionId: string): string => `${lessonId}/${questionId}`;
export const drillKey = (passageId: string, wordIndex: number): string => `drill/${passageId}/${wordIndex}`;
export const wordKey = (wordId: string): string => `word/${wordId}`;

const plainLevel: LevelOf = () => 0;

// ---------------------------------------------------------------- authored

function wrapRawQuestion(q: Question): AskedQuestion {
  if (q.type === 'choice' || q.type === 'find') {
    return { ...q, prompt: { kind: 'literal', text: q.prompt } };
  }
  return q;
}

export function authoredFor(lesson: Lesson): Item[] {
  return lesson.questions.map((raw) => ({
    key: authoredKey(lesson.id, raw.id),
    lesson,
    solutionDisplay: 'separate',
    question: wrapRawQuestion(raw),
  }));
}

// ---------------------------------------------------------------- labels (roles & endings)

/** What unit 1 teaches; before i'rab is taught nothing else is asked. */
const BASIC = ['فعل ماضٍ', 'فعل مضارع', 'فعل أمر', 'فاعل', 'مفعول به', 'مبتدأ', 'خبر', 'خبر المبتدأ'];
/** Offered beside the right ones, where the lessons so far have used them. */
const OFFERED = ['فعل ماضٍ', 'فعل مضارع', 'فاعل', 'مفعول به', 'مبتدأ', 'خبر', 'اسم مخفوض', 'نعت'];
/** They say what a word is, not what it does, so another role would be right too. */
const NOT_ROLES = ['اسم', 'اسم إشارة', 'اسم شرط', 'مخففة', 'فجائية', 'حينية'];
const EXTRA_ROLES = 2;

const roleOf = (w: Word): string | undefined => w.guide?.[0];

function overlap(a: string, b: string): boolean {
  if (a.startsWith(b) || b.startsWith(a)) return true;
  return a.includes('مضاف إليه') ? b.includes('مخفوض') : b.includes('مضاف إليه') && a.includes('مخفوض');
}

function arguable(role: string, roles: string[]): boolean {
  if (roles.some((r) => overlap(r, role))) return true;
  if (role === 'خبر') return roles.some((r) => /^(مبتدأ|اسم «)/.test(r));
  if (role === 'نعت') return roles.some((r, i) => /^(بدل|توكيد|معطوف)/.test(r) || (i > 0 && r.startsWith('فعل')));
  return false;
}

/** Builds cumulative roles seen up to each Lesson in teaching order. */
export function buildMetRoles(lessons: readonly Lesson[]): Map<string, Set<string>> {
  const metBy = new Map<string, Set<string>>();
  const met = new Set<string>();
  for (const lesson of lessons) {
    for (const e of lesson.examples) for (const w of e.words) if (w.guide) met.add(w.guide[0]);
    metBy.set(lesson.id, new Set(met));
  }
  return metBy;
}

function rolesQuestion(
  lesson: Lesson,
  { words }: Example,
  met: ReadonlySet<string>,
  rng: Rng,
): AskedLabel | null {
  const roles = words.map(roleOf);
  if (words.length < 2 || !roles.every((r): r is string => r !== undefined && !NOT_ROLES.includes(r))) return null;
  if (lesson.early && !roles.every((r) => BASIC.includes(r))) return null;
  const right = [...new Set(roles)];
  if (right.some((a, i) => right.slice(i + 1).some((b) => overlap(a, b)))) return null;
  const extra = OFFERED.filter((r) => met.has(r) && !arguable(r, roles));
  return {
    id: '',
    type: 'label',
    kind: 'roles',
    prompt: { kind: 'key', key: 'roles' },
    words: words.map((w, i) => ({ text: w.text, answer: roles[i]! })),
    options: shuffle([...right, ...shuffle(extra, rng).slice(0, EXTRA_ROLES)], rng),
  };
}

/** A verb whose ending depends on how the sentence is meant, so that two would be right. */
function openVerb(words: readonly Word[], n: number): boolean {
  const { text, irab } = words[n]!;
  if (!/^فعل مضارع/.test(roleOf(words[n]!) ?? '')) return false;
  if (n > 0 && /^[وف]\u064e/.test(text)) return true;
  return irab.includes('مجزوم') && !words.slice(0, n).some((w) => roleOf(w)?.startsWith('حرف')) && !/^ل/.test(text);
}

function endingsQuestion(lesson: Lesson, { words }: Example): AskedLabel | null {
  if (lesson.early) return null;
  if (!words.every(roleOf)) return null;
  const list = words.map((w, n): LabelWord => {
    const e = !openVerb(words, n) ? analyze(w).endings : null;
    return {
      ...(e ? { text: e.text, answer: e.answer, forms: { ...e.forms } } : { text: w.text }),
      role: roleOf(w)!,
    };
  });
  if (list.filter((w) => w.answer).length < 2) return null;
  return {
    id: '',
    type: 'label',
    kind: 'endings',
    prompt: { kind: 'key', key: 'endings' },
    words: list,
    options: [...ENDINGS],
  };
}

export function labelsFor(
  lesson: Lesson,
  met: ReadonlySet<string>,
  rng: Rng = Math.random,
): Item<AskedLabel>[] {
  return lesson.examples
    .filter((example) => !example.closing)
    .flatMap((example) =>
    [rolesQuestion(lesson, example, met, rng), endingsQuestion(lesson, example)].flatMap((q): Item<AskedLabel>[] => {
      if (!q) return [];
      const id = `${example.id}-${q.kind}`;
      const note = example.words.filter((_, n) => q.words[n]!.answer).map(noteOf).join('\n');
      return [
        {
          key: `${lesson.id}/${id}`,
          lesson,
          exampleId: example.id,
          derivedKind: q.kind,
          solutionDisplay: 'inline',
          note,
          question: { ...q, id },
        },
      ];
    }),
  );
}

// ---------------------------------------------------------------- derived example items

function leaks(irab: string, example: Example): boolean {
  return example.words.some((w) => bare(irab).includes(`«${bare(w.text)}»`));
}

export function derivedFor(
  lesson: Lesson,
  met: ReadonlySet<string>,
  levelOf: LevelOf = plainLevel,
  rng: Rng = Math.random,
): Item[] {
  const items: Item[] = labelsFor(lesson, met, rng);
  if (lesson.early) return items;

  const add = (
    exampleId: string,
    id: string,
    derivedKind: DerivedKind,
    solutionDisplay: SolutionDisplay,
    word: Word,
    reveal: string,
    question: AskedChoice | AskedFind,
  ) =>
    items.push({
      key: `${lesson.id}/${id}`,
      lesson,
      exampleId,
      derivedKind,
      solutionDisplay,
      note: noteOf(word),
      reveal,
      question: { ...question, id },
    });

  for (const example of lesson.examples) {
    if (example.closing) continue;
    const { words } = example;
    const usable = words.filter((w) => !w.irab.includes(':') && !leaks(w.irab, example));
    const distinct = new Set(usable.map((w) => w.irab)).size === usable.length;
    const repeats = new Set(words.map((w) => w.text)).size !== words.length;

    for (const [n, word] of words.entries()) {
      if (!word.focus) continue;
      const prefix = `${example.id}-${n}`;

      if (usable.includes(word) && usable.length >= 3 && distinct && !repeats) {
        const a = sentences(words, levelOf(`${lesson.id}/${prefix}-irab`), { [n]: STAR });
        add(example.id, `${prefix}-irab`, 'irab', 'in-note', word, a.reveal, {
          id: '',
          type: 'choice',
          prompt: { kind: 'key', key: 'irab' },
          sentence: a.sentence,
          correct: word.irab,
          wrong: usable.filter((w) => w !== word).map((w) => w.irab).slice(0, 3),
        });
        const b = sentences(words, levelOf(`${lesson.id}/${prefix}-word`), { [n]: STAR });
        add(example.id, `${prefix}-word`, 'word', 'separate', word, b.reveal, {
          id: '',
          type: 'find',
          prompt: { kind: 'findIrab', irab: word.irab },
          sentence: b.sentence,
        });
      }

      const g = words.length >= 3 && governor(words, n, levelOf(`${lesson.id}/${prefix}-by`));
      if (g) add(example.id, `${prefix}-by`, 'by', 'separate', word, g.reveal, g.question);
    }
  }
  return items;
}

// ---------------------------------------------------------------- numbers

const QUIZ_NUMBERS = 5;

export function numberItemFor(
  preset: NumberDrillPreset,
  form: NumberQuestionKind,
  clean: boolean,
  lesson?: Lesson,
): Item<AskedNumber> {
  return {
    key: numberKey(preset.id),
    lesson,
    solutionDisplay: 'in-note',
    note: composeNumber(preset.spec).tokens.map(noteOf).join('\n'),
    question: { id: preset.id, type: 'number', preset, form, clean },
  };
}

/** Numbers to build and to find the error in, in turn. */
function quizNumbers(lesson: Lesson, rng: Rng): Item[] {
  const clean = cleanRounds(Math.floor(QUIZ_NUMBERS / 2), rng);
  return shuffle(NUMBER_QUIZ_DRILLS, rng)
    .slice(0, QUIZ_NUMBERS)
    .map((preset, i) =>
      i % 2 === 0
        ? numberItemFor(preset, 'build', false, lesson)
        : numberItemFor(preset, 'audit', clean[(i - 1) / 2]!, lesson),
    );
}

export function lessonQuizFor(
  lesson: Lesson,
  met: ReadonlySet<string>,
  levelOf: LevelOf = plainLevel,
  rng: Rng = Math.random,
): Item[] {
  // The numbers take the place of the questions made from the examples.
  if (lesson.id === NUMBERS_LESSON_ID) return spread([...authoredFor(lesson), ...quizNumbers(lesson, rng)], rng);
  const extra = shuffle(derivedFor(lesson, met, levelOf, rng), rng);
  const one = (kinds: readonly DerivedKind[]) =>
    extra.filter((i) => i.derivedKind !== undefined && kinds.includes(i.derivedKind)).slice(0, 1);
  return spread(
    [
      ...authoredFor(lesson),
      ...one(['irab', 'word']),
      ...one(['by']),
      ...one(['roles']),
      ...one(['endings']),
    ],
    rng,
  );
}

// ---------------------------------------------------------------- drills

export const ROLE_GROUPS: readonly (readonly string[])[] = [
  ['نعت', 'توكيد', 'بدل', 'معطوف'],
  ['مفعول مطلق', 'مفعول لأجله', 'حال', 'تمييز', 'ظرف'],
  ['مبتدأ', 'خبر المبتدأ'],
  ['مضاف إليه', 'اسم مخفوض بحرف'],
];
const NOUN_ROLES = [
  'مبتدأ', 'خبر المبتدأ', 'فاعل', 'نائب فاعل', 'مفعول به', 'مضاف إليه', 'نعت',
  'اسم «كان» أو إحدى أخواتها', 'خبر «كان» أو إحدى أخواتها',
  'اسم «إنّ» أو إحدى أخواتها', 'خبر «إنّ» أو إحدى أخواتها',
  'مفعول مطلق', 'مفعول لأجله', 'حال', 'تمييز', 'ظرف', 'مستثنى', 'منادى', 'معطوف', 'توكيد', 'بدل',
];
const VERB_ROLES = ['فعل مضارع مرفوع', 'فعل مضارع منصوب', 'فعل مضارع مجزوم', 'فعل مضارع مبني'];
const BUILT_ON = ['الفتح', 'السكون', 'الضم', 'حذف النون', 'حذف حرف العلة'];
const STATES = ['مرفوع', 'منصوب', 'مخفوض', 'مجزوم'];
const PLACES = ['رفع', 'نصب', 'خفض'];
const SIGNS = [
  'الضمة الظاهرة', 'الفتحة الظاهرة', 'الكسرة الظاهرة', 'الضمة المقدرة', 'الفتحة المقدرة',
  'الواو', 'الألف', 'الياء', 'ثبوت النون', 'حذف النون', 'السكون',
];

const pickOther = (from: readonly string[], not: readonly string[], n: number, rng: Rng): string[] =>
  shuffle(from.filter((x) => !not.includes(x)), rng).slice(0, n);

/** A sign that can be seen may be written with or without «الظاهرة»: both are one answer. */
const sameSign = (sign: string): string[] => {
  const base = sign.replace(/ الظاهرة$/, '');
  return [base, `${base} الظاهرة`];
};

function drillParseQuestion(word: DrillWord, level: Fade, rng: Rng): ClozeQuestion | null {
  const clause = word.role && word.role !== 'verb' ? analyze(word).clause : null;
  if (!clause) return null;
  const extra: string[] = [];
  let text: string;

  if (clause.kind === 'inflected') {
    text = `${clause.head.replace(clause.stateWord, `{${clause.stateWord}}`)}، وعلامة إعرابه {${clause.sign}}`;
    extra.push(...pickOther(STATES, [clause.stateWord], 1, rng), ...pickOther(SIGNS, sameSign(clause.sign), 1, rng));
  } else {
    text = clause.text.replace(`في محل ${clause.placeWord}`, `في محل {${clause.placeWord}}`);
    extra.push(...pickOther(PLACES, [clause.placeWord], 1, rng));
  }

  const verb = word.role!.startsWith('فعل');
  const role = word.role!.replace(/ («.*|بحرف)$/, '').replace(/^اسم مخفوض$/, '');
  if (role && !verb && text.includes(role)) {
    text = text.replace(role, `{${role}}`);
    const near = role === 'اسم' ? ['خبر'] : role === 'خبر' ? ['اسم'] : ['فاعل', 'مبتدأ', 'مفعول به', 'نعت', 'مضاف إليه'];
    const group = ROLE_GROUPS.find((g) => g.includes(word.role!)) ?? [];
    extra.push(...pickOther(near, [role, ...group], 1, rng));
  }
  return { id: 'parse', type: 'cloze', text: `«${fadeWord(word, level)}»: ${text}`, extra };
}

function drillRoleQuestion(word: DrillWord, known: ReadonlySet<string>, rng: Rng): Omit<AskedChoice, 'sentence'> {
  if (word.role === 'verb') {
    const correct = analyze(word).builtOn!;
    return {
      id: 'role',
      type: 'choice',
      prompt: { kind: 'key', key: 'builtOn' },
      correct,
      wrong: pickOther(BUILT_ON, [correct, ...(correct === 'الفتح المقدر' ? ['الفتح'] : [])], 3, rng),
    };
  }
  const role = word.role!;
  if (role.startsWith('فعل')) {
    return {
      id: 'role',
      type: 'choice',
      prompt: { kind: 'key', key: 'verb' },
      correct: role,
      wrong: VERB_ROLES.filter((r) => r !== role),
    };
  }
  const avoid = [role, ...(ROLE_GROUPS.find((g) => g.includes(role)) ?? [])];
  const candidates = NOUN_ROLES.filter((r) => !avoid.includes(r));
  const met = shuffle(candidates.filter((r) => known.has(r)), rng);
  const wrong = [...met, ...candidates.filter((r) => !known.has(r))].slice(0, 3);
  return { id: 'role', type: 'choice', prompt: { kind: 'key', key: 'role' }, correct: role, wrong };
}

export function drillItemFor(
  collection: Collection,
  passage: Passage,
  wordIndex: number,
  { seen, level = 0, knownRoles, early, rng = Math.random }: DrillItemOptions,
): Item {
  const word = passage.words[wordIndex];
  if (!word?.role) throw new RangeError(`Passage word ${passage.id}/${wordIndex} has no askable role`);
  const { sentence, reveal } = sentences(passage.words, level, { [wordIndex]: STAR });
  const base = {
    key: drillKey(passage.id, wordIndex),
    passage,
    collection,
    note: noteOf(word),
    reveal,
    ...(early?.length ? { early } : {}),
  };

  const kinds: (() => Item)[] = [
    () => ({ ...base, solutionDisplay: 'separate', question: { ...drillRoleQuestion(word, knownRoles, rng), sentence } }),
  ];
  const by = passage.words.length >= 3 && governor(passage.words, wordIndex, level);
  if (by) kinds.push(() => ({ ...base, solutionDisplay: 'separate', reveal: by.reveal, question: by.question }));
  const { sign } = analyze(word);
  if (sign) {
    kinds.push(() => ({
      ...base,
      solutionDisplay: 'separate',
      question: {
        id: 'sign',
        type: 'choice',
        prompt: { kind: 'key', key: 'sign' },
        sentence,
        correct: sign,
        wrong: pickOther(SIGNS, sameSign(sign), 3, rng),
      },
    }));
  }
  const parse = drillParseQuestion(word, level, rng);
  if (parse) kinds.push(() => ({ ...base, solutionDisplay: 'separate', question: { ...parse, sentence } }));
  return kinds[seen % kinds.length]!();
}

// ---------------------------------------------------------------- warm-up words

/** The meanings a translation lists: "boy, young man" has two. */
const sensesOf = (meaning: string): string[] =>
  meaning.replace(/\([^)]*\)/g, '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export function wordItemFor(
  word: VocabWord,
  locale: Exclude<Locale, 'ar'>,
  vocabulary: readonly VocabWord[],
  rng: Rng = Math.random,
): Item<AskedChoice> {
  const correct = word.meaning[locale];
  const right = sensesOf(correct);
  const others = vocabulary.filter(
    (w) => w.kind === word.kind && !sensesOf(w.meaning[locale]).some((s) => right.includes(s)),
  );
  const wrong = [...new Set(shuffle(others, rng).map((w) => w.meaning[locale]))].slice(0, 3);
  return {
    key: wordKey(word.id),
    solutionDisplay: 'separate',
    question: {
      id: word.id,
      type: 'choice',
      prompt: { kind: 'key', key: 'wordMeaning' },
      sentence: word.text,
      correct,
      wrong,
    },
  };
}
