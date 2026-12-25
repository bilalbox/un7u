import type { Word } from '../content/types';
import type { State } from './irab';

/**
 * Where the i'rab of a word can be seen, read from its written i'rab. Positions
 * are indexes in `text`, from `from` up to but not including `to`.
 *
 * - `sign`: the vowel mark or letter that is its sign.
 * - `place`: a built word or attached pronoun that only holds a place (في محل).
 * - `dropped`: the sign is a letter that is gone (حذف).
 * - `implied`: the sign cannot be heard (مقدر); `from` to `to` is the letter it belongs to.
 *
 * A phrase or clause that holds a place gives nothing: the syntax trees show those.
 */
export type Part =
  | { kind: 'sign' | 'place' | 'implied'; state: State; from: number; to: number }
  | { kind: 'dropped'; state: State };

interface Letter {
  ch: string;
  from: number;
  /** After the marks on the letter. */
  to: number;
}

const MARK = /[\u064b-\u0652\u0670]/;

const STATE_OF: Record<string, State> = {
  مرفوع: 'raf', رفعه: 'raf', رفع: 'raf',
  منصوب: 'nasb', نصبه: 'nasb', نصب: 'nasb',
  مخفوض: 'khafd', خفضه: 'khafd', خفض: 'khafd',
  مجزوم: 'jazm', جزمه: 'jazm', جزم: 'jazm',
};
const VOWEL: Record<string, string> = { الضمة: '\u064f\u064c', الفتحة: '\u064e\u064b', الكسرة: '\u0650\u064d', السكون: '\u0652' };
const LETTER: Record<string, string> = { الواو: 'و', الألف: 'ا', الياء: 'ي' };
/** The sign of each state where the i'rab names none, as in the first unit. */
const PLAIN: Record<State, string> = { raf: 'الضمة', nasb: 'الفتحة', khafd: 'الكسرة', jazm: 'السكون' };

const PRONOUN: Record<string, string> = {
  الهاء: 'ه', الكاف: 'ك', الياء: 'ي', 'الياء الثانية': 'ي', التاء: 'ت', النون: 'ن', الواو: 'و', الألف: 'ا', '«نا»': 'نا',
};

const SIGN = /علامة (رفعه|نصبه|خفضه|جزمه) (الضمة|الفتحة|الكسرة|السكون|الواو|الألف|الياء|ثبوت النون|حذف)[^،]*/;
const PLACE = /في محل (رفع|نصب|خفض|جزم)/;
const HEAD = /^و?([^:]+): (.*)$/;

function lettersOf(text: string): Letter[] {
  const letters: Letter[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = letters.at(-1);
    if (MARK.test(text[i]!) && last) last.to = i + 1;
    else letters.push({ ch: text[i]!, from: i, to: i + 1 });
  }
  return letters;
}

/** One spelling for the letters that an i'rab writes without their marks. */
const plain = (s: string): string => s.replace(/[أإآٱ]/g, 'ا');

/** First letter of `name` in the word, searching from `start`. */
function find(letters: Letter[], name: string, start: number): number {
  const wanted = plain([...name].filter((c) => !MARK.test(c)).join(''));
  return plain(letters.map((l) => l.ch).join('')).indexOf(wanted, start);
}

interface Clause {
  /** What the clause is about: the word (null), a named part of it, or a phrase (undefined). */
  about: string | null | undefined;
  text: string;
}

function clausesOf(irab: string): Clause[] {
  let about: Clause['about'] = null;
  return irab.split(/،\s*/).map((clause) => {
    const [, head, rest] = HEAD.exec(clause) ?? [];
    if (head) {
      about = head;
      return { about, text: rest! };
    }
    // "والجملة", "والجار والمجرور", "وفاعله" and the like turn to something else.
    if (/^و/.test(clause) && !/^و(علامة|هو مضاف|حُرّك)/.test(clause)) about = undefined;
    return { about, text: clause };
  });
}

export function partsOf(word: Pick<Word, 'text' | 'irab' | 'guide'>): Part[] {
  const { text, irab } = word;
  const letters = lettersOf(text);
  const clauses = clausesOf(irab);
  const parts: Part[] = [];
  const span = (kind: 'sign' | 'place' | 'implied', state: State, a: number, b: number) =>
    parts.push({ kind, state, from: letters[a]!.from, to: letters[b - 1]!.to });

  // Attached pronouns, from the last to the first.
  const protects = irab.includes('والنون للوقاية');
  let end = letters.length;
  const pronouns: { at: number; ch: string }[] = [];
  let shared: Letter | undefined;
  for (const { about, text: said } of clauses.toReversed()) {
    const ch = about ? PRONOUN[about] : undefined;
    if (!ch || !/^ضمير/.test(said)) continue;
    let at = end - ch.length;
    while (at > 0 && !letters.slice(at, at + ch.length).every((l, i) => l.ch === ch[i])) at--;
    if (at <= 0) continue;
    let stop = at + ch.length;
    // هم، كما، تنّ: the letters after the pronoun belong to it.
    if ('هكت'.includes(ch)) while (stop < end && 'مان'.includes(letters[stop]!.ch) && !(protects && letters[stop]!.ch === 'ن')) stop++;
    const place = PLACE.exec(said);
    if (about === 'الياء الثانية') {
      // يَدَيَّ: one letter is written for two, and its shadda and vowel stand for the second.
      shared = letters[at]!;
      if (place) parts.push({ kind: 'place', state: STATE_OF[place[1]!]!, from: shared.from + 1, to: shared.to });
      end = at + 1;
      continue;
    }
    if (place) span('place', STATE_OF[place[1]!]!, at, stop);
    pronouns.push({ at, ch });
    end = at;
  }
  // The word itself, without its pronouns and the نون that protects its vowel.
  if (protects && letters[end - 1]?.ch === 'ن') end--;

  let signed = false;
  clauses.forEach(({ about, text: said }, i) => {
    if (about === undefined || (about && PRONOUN[about] && /^ضمير/.test(said))) return;
    let start = 0;
    let stop = end;
    if (about && i > 0) {
      const at = find(letters, about, 1);
      if (at > 0) [start, stop] = [at, Math.min(end, at + [...about].filter((c) => !MARK.test(c)).length)];
    } else if (about) {
      // أيّ in «أيّها», which another word is attached to.
      if (find(letters, about, 0) === 0) stop = Math.min(end, [...about].filter((c) => !MARK.test(c)).length);
    }

    const place = PLACE.exec(said);
    if (place) return void span('place', STATE_OF[place[1]!]!, start, stop);

    const named = SIGN.exec(said);
    const state = STATE_OF[named?.[1] ?? /مرفوع|منصوب|مخفوض|مجزوم/.exec(said)?.[0] ?? ''];
    // A word has one sign, and a named one goes before one that is only understood from the state.
    if (!state || signed || (!named && SIGN.test(irab))) return;
    signed = true;
    const guide = word.guide?.[2];
    const sign = named?.[2] ?? (guide ? `ال${guide}` : PLAIN[state]);
    const last = letters[end - 1]!;

    if (sign === 'حذف') return void parts.push({ kind: 'dropped', state });
    if (named?.[0].includes('المقدر') || irab.includes('وحُرّك')) return void span('implied', state, end - 1, end);
    if (sign === 'ثبوت النون') {
      // After the pronoun that is its subject: يكتبونَ.
      const subject = pronouns.at(-1)?.at ?? 0;
      const at = letters.findIndex((l, n) => n > subject && l.ch === 'ن');
      if (at > 0) span('sign', state, at, at + 1);
    } else if (LETTER[sign]) {
      const at = last.ch === LETTER[sign] ? end - 1 : last.ch === 'ن' && letters[end - 2]?.ch === LETTER[sign] ? end - 2 : -1;
      if (at >= 0) parts.push({ kind: 'sign', state, from: letters[at]!.from, to: letters[at] === shared ? letters[at]!.from + 1 : letters[at]!.to });
    } else {
      // The vowel stands on the last letter, or before a silent one: رَجُلًا، عَمْرٌو.
      const before = letters[end - 2];
      const silent =
        before &&
        last.to - last.from === 1 &&
        (/[\u064b-\u064d]/.test(text.slice(before.from, before.to)) || irab.includes('للإطلاق'));
      const on = silent ? before : last;
      const at = [...text.slice(on.from, on.to)].findIndex((c) => VOWEL[sign]!.includes(c));
      if (at > 0) parts.push({ kind: 'sign', state, from: on.from + at, to: on.from + at + 1 });
    }
  });
  return parts.sort((a, b) => ('from' in a ? a.from : Infinity) - ('from' in b ? b.from : Infinity));
}
