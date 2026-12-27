/**
 * Unified I'rab Analysis module: single parser over a word's written Arabic
 * i'rab and surface text, serving Signed Word colouring, Example state,
 * harakat fading, Drill Passage prompts/cloze, and whole-sentence endings.
 */

export type State = 'raf' | 'nasb' | 'khafd' | 'jazm';

/** 0 = all marks, 1 = parsed vowel sign (+ ـه harmony vowel) hidden, 2 = all vowels except shadda (passive falls back to 1). */
export type Fade = 0 | 1 | 2;

export interface WordInput {
  readonly text: string;
  readonly irab: string;
  readonly guide?: readonly string[];
}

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
  | { readonly kind: 'sign' | 'place' | 'implied'; readonly state: State; readonly from: number; readonly to: number }
  | { readonly kind: 'dropped'; readonly state: State };

export const ENDINGS = ['ضمة', 'فتحة', 'كسرة', 'سكون'] as const;
export type Ending = (typeof ENDINGS)[number];

/** The mark of each ending, alone and doubled (tanwin). */
export const ENDING_MARKS: Readonly<Record<Ending, readonly [single: string, tanwin: string]>> = {
  ضمة: ['\u064f', '\u064c'],
  فتحة: ['\u064e', '\u064b'],
  كسرة: ['\u0650', '\u064d'],
  سكون: ['\u0652', '\u0652'],
};

export interface WordEndings {
  /** Word stem without its final vowel sign (and without silent tanwin-fatha alif). */
  readonly text: string;
  readonly answer: Ending;
  readonly forms: Readonly<Record<Ending, string>>;
}

export type StateWord = 'مرفوع' | 'منصوب' | 'مخفوض' | 'مجزوم';
export type PlaceWord = 'رفع' | 'نصب' | 'خفض';

export type IrabClause =
  | {
      readonly kind: 'inflected';
      /** Own-word clause up to its sign, with governor clues stripped. */
      readonly head: string;
      readonly state: State;
      readonly stateWord: StateWord;
      /** Explicit Arabic sign phrase (e.g. 'الضمة الظاهرة', 'الواو', 'حذف النون'). */
      readonly sign: string;
    }
  | {
      readonly kind: 'place';
      /** Own-word built-in-place clause (e.g. 'اسم موصول مبني على السكون في محل رفع خبر'). */
      readonly text: string;
      readonly state: State;
      readonly placeWord: PlaceWord;
    };

export interface Analysis {
  /** Own-word i'rab state, consistent with `parts` (never a phrase-only state). */
  readonly state: State | null;
  /** Coloured spans in ascending text order (`dropped` last). */
  readonly parts: readonly Part[];
  /** Explicit sign phrase named in `irab`, or `null` if unnamed/built. */
  readonly sign: string | null;
  /** Built-on form after `مبني على `, or `null`. */
  readonly builtOn: string | null;
  /** Own-word grammatical clause ready for Drill Passage cloze blanking, or `null`. */
  readonly clause: IrabClause | null;
  /** Stem and four vocalized forms when a visible final vowel mark is the sign, else `null`. */
  readonly endings: WordEndings | null;
}

// ---------------------------------------------------------------- internals

interface Letter {
  ch: string;
  from: number;
  /** After the marks on the letter. */
  to: number;
}

interface Clause {
  /** What the clause is about: the word (null), a named part of it, or a phrase (undefined). */
  about: string | null | undefined;
  text: string;
}

const MARK = /[\u064b-\u0652\u0670]/;
const VOWELS = /[\u064b-\u0650\u0652]/g;

const STATE_OF: Record<string, State> = {
  مرفوع: 'raf', رفعه: 'raf', رفع: 'raf',
  منصوب: 'nasb', نصبه: 'nasb', نصب: 'nasb',
  مخفوض: 'khafd', خفضه: 'khafd', خفض: 'khafd',
  مجزوم: 'jazm', جزمه: 'jazm', جزم: 'jazm',
};
const STATE_WORDS: readonly StateWord[] = ['مرفوع', 'منصوب', 'مخفوض', 'مجزوم'];

const VOWEL: Record<string, string> = { الضمة: '\u064f\u064c', الفتحة: '\u064e\u064b', الكسرة: '\u0650\u064d', السكون: '\u0652' };
const LETTER: Record<string, string> = { الواو: 'و', الألف: 'ا', الياء: 'ي' };
/** The sign of each state where the i'rab names none, as in the first unit. */
const PLAIN: Record<State, string> = { raf: 'الضمة', nasb: 'الفتحة', khafd: 'الكسرة', jazm: 'السكون' };

const PRONOUN: Record<string, string> = {
  الهاء: 'ه', الكاف: 'ك', الياء: 'ي', 'الياء الثانية': 'ي', التاء: 'ت', النون: 'ن', الواو: 'و', الألف: 'ا', '«نا»': 'نا',
};

const SIGN = /علامة (رفعه|نصبه|خفضه|جزمه) (الضمة|الفتحة|الكسرة|السكون|الواو|الألف|الياء|ثبوت النون|حذف)[^،]*/;
const DRILL_SIGN = /وعلامة (?:رفعه|نصبه|خفضه|جزمه) ((?:الضمة|الفتحة|الكسرة) (?:الظاهرة|المقدرة)|ثبوت النون|حذف النون|حذف حرف العلة|الضمة|الفتحة|الكسرة|الواو|الألف|الياء|السكون)/;
const BUILT_ON = /مبني على (الفتح المقدر|الفتح|الكسر|السكون|الضم|حذف حرف العلة|حذف النون)/;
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

function parseClause(irab: string): { sign: string | null; builtOn: string | null; clause: IrabClause | null } {
  const builtOn = BUILT_ON.exec(irab)?.[1] ?? null;
  const named = DRILL_SIGN.exec(irab);
  const sign = named?.[1] ?? null;
  if (named) {
    const start = irab.lastIndexOf(': ', named.index);
    const from = start < 0 ? 0 : start + 2;
    const raw = irab.slice(from, named.index + named[0].length);
    // What governs the word would give its state away.
    const clean = raw.replace(/ (بـ«|بلام الأمر|بحرف الخفض|لأنه (فعل|جواب))[^،]*(?=،)/, '');
    const head = clean.replace(DRILL_SIGN, '').replace(/،\s*$/, '');
    const stateWord = STATE_WORDS.find((s) => head.includes(s));
    if (stateWord) {
      return {
        sign,
        builtOn,
        clause: { kind: 'inflected', head, state: STATE_OF[stateWord]!, stateWord, sign: sign! },
      };
    }
    return { sign, builtOn, clause: null };
  }
  const builtPlace = /^[^:،]*مبني على [^:،]*في محل (رفع|نصب|خفض)[^:،]*/.exec(irab);
  if (builtPlace) {
    const placeWord = builtPlace[1] as PlaceWord;
    return {
      sign: null,
      builtOn,
      clause: { kind: 'place', text: builtPlace[0], state: STATE_OF[placeWord]!, placeWord },
    };
  }
  return { sign: null, builtOn, clause: null };
}

interface InternalInspection {
  state: State | null;
  parts: Part[];
  vowelSign: { from: number; to: number } | null;
  haPronoun: Letter | null;
}

function inspect(word: WordInput): InternalInspection {
  const { text, irab } = word;
  const letters = lettersOf(text);
  const clauses = clausesOf(irab);
  const parts: Part[] = [];
  const span = (kind: 'sign' | 'place' | 'implied', state: State, a: number, b: number) =>
    parts.push({ kind, state, from: letters[a]!.from, to: letters[b - 1]!.to });

  // Attached pronouns, from the last to the first.
  const protects = irab.includes('والنون للوقاية');
  let end = letters.length;
  const pronouns: { at: number; ch: string; state: State | null }[] = [];
  let shared: Letter | undefined;
  let haPronoun: Letter | null = null;

  for (const { about, text: said } of clauses.toReversed()) {
    const ch = about ? PRONOUN[about] : undefined;
    if (!ch || !/^ضمير/.test(said)) continue;
    let at = end - ch.length;
    while (at > 0 && !letters.slice(at, at + ch.length).every((l, i) => l.ch === ch[i])) at--;
    if (at <= 0) continue;
    let stop = at + ch.length;
    // هم، كما، تنّ: the letters after the pronoun belong to it.
    if ('هكت'.includes(ch)) {
      while (stop < end && 'مان'.includes(letters[stop]!.ch) && !(protects && letters[stop]!.ch === 'ن')) stop++;
    }
    const place = PLACE.exec(said);
    const placeState = place ? STATE_OF[place[1]!]! : null;
    if (about === 'الياء الثانية') {
      // يَدَيَّ: one letter is written for two, and its shadda and vowel stand for the second.
      shared = letters[at]!;
      if (placeState) parts.push({ kind: 'place', state: placeState, from: shared.from + 1, to: shared.to });
      end = at + 1;
      continue;
    }
    if (placeState) span('place', placeState, at, stop);
    if (about === 'الهاء') haPronoun = letters[at]!;
    pronouns.push({ at, ch, state: placeState });
    end = at;
  }
  // The word itself, without its pronouns and the نون that protects its vowel.
  if (protects && letters[end - 1]?.ch === 'ن') end--;

  let signed = false;
  let ownState: State | null = null;
  let vowelSign: { from: number; to: number } | null = null;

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
    if (place) {
      const st = STATE_OF[place[1]!]!;
      ownState ??= st;
      if (letters.length > 0 && start < stop) span('place', st, start, stop);
      return;
    }

    const named = SIGN.exec(said);
    const state = STATE_OF[named?.[1] ?? /مرفوع|منصوب|مخفوض|مجزوم/.exec(said)?.[0] ?? ''];
    // A word has one sign, and a named one goes before one that is only understood from the state.
    if (!state || signed || (!named && SIGN.test(irab))) return;
    signed = true;
    ownState ??= state;
    const guide = word.guide?.[2];
    const sign = named?.[2] ?? (guide ? `ال${guide}` : PLAIN[state]);
    const last = letters[end - 1];
    if (!last) return;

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
      if (at > 0) {
        vowelSign = { from: on.from + at, to: on.from + at + 1 };
        parts.push({ kind: 'sign', state, from: vowelSign.from, to: vowelSign.to });
      }
    }
  });

  // Built past/imperative verbs without their own في محل stay uncoloured even with an attached pronoun.
  const builtVerb = clauses.some((c) => c.about !== undefined && !(c.about && PRONOUN[c.about] && /^ضمير/.test(c.text)) && /^فعل (ماضٍ|أمر)/.test(c.text));
  const pronounState = !builtVerb ? (pronouns.toReversed().find((p) => p.state !== null)?.state ?? null) : null;
  const state = ownState ?? pronounState;

  parts.sort((a, b) => ('from' in a ? a.from : Infinity) - ('from' in b ? b.from : Infinity));
  return { state, parts, vowelSign, haPronoun };
}

function buildEndings(text: string, vowelSign: { from: number; to: number } | null): WordEndings | null {
  if (!vowelSign) return null;
  const mark = text[vowelSign.from]!;
  const answer = ENDINGS.find((e) => ENDING_MARKS[e].includes(mark));
  const after = text.slice(vowelSign.to);
  // The silent ا of رَجُلًا would give the فتحة away, so it comes and goes with it.
  if (!answer || !(after === '' || (after === 'ا' && mark === '\u064b'))) return null;
  const stem = text.slice(0, vowelSign.from);
  const doubled = /[\u064b-\u064d]/.test(mark);
  const form = (e: Ending): string => {
    if (e === answer) return text;
    const alif = e === 'فتحة' && doubled && !/(ة|اء)\u0651?$/.test(stem);
    return stem + ENDING_MARKS[e][doubled ? 1 : 0] + (alif ? 'ا' : '');
  };
  return {
    text: stem,
    answer,
    forms: Object.fromEntries(ENDINGS.map((e) => [e, form(e)])) as Record<Ending, string>,
  };
}

// ---------------------------------------------------------------- public seam

/** Unified grammatical analysis of an Arabic word and its written i'rab. */
export function analyze(word: WordInput): Analysis {
  const { state, parts, vowelSign } = inspect(word);
  const { sign, builtOn, clause } = parseClause(word.irab);
  const endings = buildEndings(word.text, vowelSign);
  return { state, parts, sign, builtOn, clause, endings };
}

/** The word with the harakat that give its i'rab away hidden according to `level`. */
export function fadeWord(word: WordInput, level: Fade): string {
  if (level === 0) return word.text;
  // A passive verb is told from an active one by its vowels alone, so level 2 falls back to level 1.
  if (level === 2 && !word.irab.includes('للمجهول')) return word.text.replace(VOWELS, '');
  const { vowelSign, haPronoun } = inspect(word);
  if (!vowelSign) return word.text;

  // Hide the parsed vowel sign and any harmony vowel (ُ/ِ) on an attached ـه pronoun.
  let out = word.text;
  if (haPronoun) {
    const head = out.slice(haPronoun.from, haPronoun.to);
    const cleaned = head.replace(/^ه[\u064f\u0650]/, 'ه');
    if (cleaned !== head) out = out.slice(0, haPronoun.from) + cleaned + out.slice(haPronoun.to);
  }
  return out.slice(0, vowelSign.from) + out.slice(vowelSign.to);
}
