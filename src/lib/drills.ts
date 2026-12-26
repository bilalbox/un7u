import type { ClozeQuestion, Collection, DrillWord, Passage } from '../content/types';
import { ui } from '../ui';
import { fadeWord, type Fade } from './harakat';
import { STAR, governor, noteOf, sentences, shuffle, type AskedChoice, type Item } from './questions';

/** Drill questions are made from the written i'rab of each word. */

export const drillKey = (passage: Passage, n: number): string => `drill/${passage.id}/${n}`;

/** Places that could be confused with each other are never offered together. */
const GROUPS = [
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

const SIGN = /وعلامة (?:رفعه|نصبه|خفضه|جزمه) ((?:الضمة|الفتحة|الكسرة) (?:الظاهرة|المقدرة)|ثبوت النون|حذف النون|حذف حرف العلة|الضمة|الفتحة|الكسرة|الواو|الألف|الياء|السكون)/;

const pickOther = (from: string[], not: string[], n: number): string[] =>
  shuffle(from.filter((x) => !not.includes(x))).slice(0, n);

export const signOf = (irab: string): string | undefined => SIGN.exec(irab)?.[1];

/** The part of the i'rab about the word itself, up to its sign. */
function mainClause(irab: string): string | null {
  const sign = SIGN.exec(irab);
  if (sign) {
    const start = irab.lastIndexOf(': ', sign.index);
    const from = start < 0 ? 0 : start + 2;
    return irab.slice(from, sign.index + sign[0].length);
  }
  return /^[^:،]*مبني على [^:،]*في محل (رفع|نصب|خفض)[^:،]*/.exec(irab)?.[0] ?? null;
}

/** "«word»: {place} {state}، وعلامة إعرابه {sign}" with a word bank. */
export function parseQuestion(word: DrillWord, level: Fade = 0): ClozeQuestion | null {
  let text = word.role && word.role !== 'verb' ? mainClause(word.irab) : null;
  if (!text) return null;
  // What governs the word would give its state away.
  text = text.replace(/ (بـ«|بلام الأمر|بحرف الخفض|لأنه (فعل|جواب))[^،]*(?=،)/, '');
  const extra: string[] = [];
  const sign = signOf(text);

  if (sign) {
    const state = STATES.find((s) => text!.includes(s))!;
    text = text
      .replace(SIGN, `وعلامة إعرابه {${sign}}`)
      .replace(state, `{${state}}`);
    extra.push(...pickOther(STATES, [state], 1), ...pickOther(SIGNS, [sign], 1));
  } else {
    const place = /في محل (رفع|نصب|خفض)/.exec(text)![1]!;
    text = text.replace(`في محل ${place}`, `في محل {${place}}`);
    extra.push(...pickOther(PLACES, [place], 1));
  }

  // «اسم «كان»…» and «خبر «إنّ»…» are blanked as اسم and خبر.
  const verb = word.role!.startsWith('فعل');
  const role = word.role!.replace(/ («.*|بحرف)$/, '').replace(/^اسم مخفوض$/, '');
  if (role && !verb && text.includes(role)) {
    text = text.replace(role, `{${role}}`);
    const near = role === 'اسم' ? ['خبر'] : role === 'خبر' ? ['اسم'] : ['فاعل', 'مبتدأ', 'مفعول به', 'نعت', 'مضاف إليه'];
    const group = GROUPS.find((g) => g.includes(word.role!)) ?? [];
    extra.push(...pickOther(near, [role, ...group], 1));
  }
  return { id: 'parse', type: 'cloze', text: `«${fadeWord(word, level)}»: ${text}`, extra };
}

function roleQuestion(word: DrillWord, known: Set<string>): Omit<AskedChoice, 'sentence'> {
  if (word.role === 'verb') {
    const correct = /مبني على (الفتح المقدر|الفتح|السكون|الضم|حذف حرف العلة|حذف النون)/.exec(word.irab)![1]!;
    return {
      id: 'role',
      type: 'choice',
      prompt: () => ui.prompts.builtOn,
      correct,
      wrong: pickOther(BUILT_ON, [correct, ...(correct === 'الفتح المقدر' ? ['الفتح'] : [])], 3),
    };
  }
  const role = word.role!;
  if (role.startsWith('فعل')) {
    return { id: 'role', type: 'choice', prompt: () => ui.prompts.verb, correct: role, wrong: VERB_ROLES.filter((r) => r !== role) };
  }
  const avoid = [role, ...(GROUPS.find((g) => g.includes(role)) ?? [])];
  const candidates = NOUN_ROLES.filter((r) => !avoid.includes(r));
  // Prefer places the learner has met; fill up with the most basic ones.
  const met = shuffle(candidates.filter((r) => known.has(r)));
  const wrong = [...met, ...candidates.filter((r) => !known.has(r))].slice(0, 3);
  return { id: 'role', type: 'choice', prompt: () => ui.prompts.role, correct: role, wrong };
}

/**
 * One question about word `n`. The kind changes each time the word is seen:
 * its place, its governor, its sign, then the whole i'rab.
 */
export function drillItem(
  collection: Collection,
  passage: Passage,
  n: number,
  { seen, level, known }: { seen: number; level: Fade; known: Set<string> },
): Item {
  const word = passage.words[n]!;
  const { sentence, reveal } = sentences(passage.words, level, { [n]: STAR });
  const base = { key: drillKey(passage, n), passage, collection, note: noteOf(word), reveal };

  const kinds: (() => Item)[] = [
    () => ({ ...base, question: { ...roleQuestion(word, known), sentence } }),
  ];
  const by = passage.words.length >= 3 && governor(passage.words, n, level);
  if (by) kinds.push(() => ({ ...base, reveal: by.reveal, question: by.question }));
  const sign = signOf(word.irab);
  if (sign) {
    kinds.push(() => ({
      ...base,
      question: {
        id: 'sign',
        type: 'choice',
        prompt: () => ui.prompts.sign,
        sentence,
        correct: sign,
        wrong: pickOther(SIGNS, [sign], 3),
      },
    }));
  }
  const parse = parseQuestion(word, level);
  if (parse) kinds.push(() => ({ ...base, question: { ...parse, sentence } }));
  return kinds[seen % kinds.length]!();
}
