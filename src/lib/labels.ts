import { lessons } from '../content';
import type { Example, LabelQuestion, LabelWord, Lesson, Word } from '../content/types';
import { ui } from '../ui';
import { shuffle, type AskedLabel } from './questions';
import { partsOf } from './signs';

/**
 * Questions about a whole sentence, built from an example: what each word does
 * in it (`roles`), and which ending each word takes for what it does (`endings`).
 */

// ---------------------------------------------------------------- roles

/** What unit 1 teaches; before i'rab is taught nothing else is asked. */
const BASIC = ['فعل ماضٍ', 'فعل مضارع', 'فعل أمر', 'فاعل', 'مفعول به', 'مبتدأ', 'خبر', 'خبر المبتدأ'];
/** Offered beside the right ones, where the lessons so far have used them. */
const OFFERED = ['فعل ماضٍ', 'فعل مضارع', 'فاعل', 'مفعول به', 'مبتدأ', 'خبر', 'اسم مخفوض', 'نعت'];
/** They say what a word is, not what it does, so another role would be right too. */
const NOT_ROLES = ['اسم', 'اسم إشارة', 'اسم شرط', 'مخففة', 'فجائية', 'حينية'];
const EXTRA = 2;

const roleOf = (w: Word): string | undefined => w.guide?.[0];

/** Whether a word with one of the roles could rightly be given the other. */
function overlap(a: string, b: string): boolean {
  if (a.startsWith(b) || b.startsWith(a)) return true;
  // What is مضاف إليه is an اسم مخفوض as well.
  return a.includes('مضاف إليه') ? b.includes('مخفوض') : b.includes('مضاف إليه') && a.includes('مخفوض');
}

/** Whether a role not in the sentence could still be defended for one of its words. */
function arguable(role: string, roles: string[]): boolean {
  if (roles.some((r) => overlap(r, role))) return true;
  // A verb or a phrase may stand for a clause that is the خبر.
  if (role === 'خبر') return roles.some((r) => /^(مبتدأ|اسم «)/.test(r));
  // So may a later verb for a clause that is a نعت, and some call the noun after «هذا» one.
  if (role === 'نعت') return roles.some((r, i) => /^(بدل|توكيد|معطوف)/.test(r) || (i > 0 && r.startsWith('فعل')));
  return false;
}

/** The roles that the examples have used up to the end of a lesson. */
const metBy = new Map<string, Set<string>>();
{
  const met = new Set<string>();
  for (const lesson of lessons) {
    for (const e of lesson.examples) for (const w of e.words) if (w.guide) met.add(w.guide[0]);
    metBy.set(lesson.id, new Set(met));
  }
}

export function rolesQuestion(lesson: Lesson, { words }: Example): AskedLabel | null {
  const roles = words.map(roleOf);
  if (words.length < 2 || !roles.every((r): r is string => r !== undefined && !NOT_ROLES.includes(r))) return null;
  if (lesson.early && !roles.every((r) => BASIC.includes(r))) return null;
  const right = [...new Set(roles)];
  if (right.some((a, i) => right.slice(i + 1).some((b) => overlap(a, b)))) return null;
  const met = metBy.get(lesson.id)!;
  const extra = OFFERED.filter((r) => met.has(r) && !arguable(r, roles));
  return {
    id: '',
    type: 'label',
    kind: 'roles',
    prompt: () => ui.prompts.roles,
    words: words.map((w, i) => ({ text: w.text, answer: roles[i]! })),
    options: shuffle([...right, ...shuffle(extra).slice(0, EXTRA)]),
  };
}

// -------------------------------------------------------------- endings

export const ENDINGS = ['ضمة', 'فتحة', 'كسرة', 'سكون'] as const;
type Ending = (typeof ENDINGS)[number];
/** The mark of each ending, alone and doubled. */
export const MARKS: Record<Ending, [string, string]> = {
  ضمة: ['\u064f', '\u064c'],
  فتحة: ['\u064e', '\u064b'],
  كسرة: ['\u0650', '\u064d'],
  سكون: ['\u0652', '\u0652'],
};

/** The word without its ending and with each one, where a vowel on its last letter is its sign. */
export function endingsOf(word: Word): Pick<LabelWord, 'text' | 'answer' | 'forms'> | null {
  const { text } = word;
  const sign = partsOf(word).find((p) => p.kind === 'sign');
  if (!sign || !('from' in sign) || sign.to - sign.from !== 1) return null;
  const mark = text[sign.from]!;
  const answer = ENDINGS.find((e) => MARKS[e].includes(mark));
  const after = text.slice(sign.to);
  // The silent ا of رَجُلًا would give the فتحة away, so it comes and goes with it.
  if (!answer || !(after === '' || (after === 'ا' && mark === '\u064b'))) return null;
  const stem = text.slice(0, sign.from);
  const doubled = /[\u064b-\u064d]/.test(mark);
  const form = (e: Ending): string => {
    if (e === answer) return text;
    const alif = e === 'فتحة' && doubled && !/(ة|اء)\u0651?$/.test(stem);
    return stem + MARKS[e][doubled ? 1 : 0] + (alif ? 'ا' : '');
  };
  return { text: stem, answer, forms: Object.fromEntries(ENDINGS.map((e) => [e, form(e)])) };
}

/** A verb whose ending depends on how the sentence is meant, so that two would be right. */
function open(words: Word[], n: number): boolean {
  const { text, irab } = words[n]!;
  if (!/^فعل مضارع/.test(roleOf(words[n]!) ?? '')) return false;
  // After و and ف it may follow the verb before it or not.
  if (n > 0 && /^[وف]\u064e/.test(text)) return true;
  // مَا and مَنْ may be a condition or not; a particle leaves no doubt.
  return irab.includes('مجزوم') && !words.slice(0, n).some((w) => roleOf(w)?.startsWith('حرف')) && !/^ل/.test(text);
}

export function endingsQuestion(lesson: Lesson, { words }: Example): AskedLabel | null {
  if (lesson.early) return null;
  // The role decides the ending: without it «سأل المعلم الطالب» could be read in two ways, and so could «لا تترك».
  if (!words.every(roleOf)) return null;
  const list = words.map((w, n): LabelWord => ({ ...((!open(words, n) && endingsOf(w)) || { text: w.text }), role: roleOf(w)! }));
  if (list.filter((w) => w.answer).length < 2) return null;
  return { id: '', type: 'label', kind: 'endings', prompt: () => ui.prompts.endings, words: list, options: [...ENDINGS] };
}

/** Which words are right, given the option put on each; words not asked are. */
export const checkLabels = (q: Pick<LabelQuestion, 'words'>, given: (string | null)[]): boolean[] =>
  q.words.map((w, i) => w.answer === undefined || given[i] === w.answer);
