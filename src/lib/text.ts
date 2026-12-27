const MARKS = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g;

/** Arabic text without vowel marks or tatweel. */
export const bare = (s: string): string => s.replace(MARKS, '');

/**
 * Form used to compare typed answers. Vowel marks, hamza seats, ta marbuta and
 * punctuation do not count; "ال" and the letters that show i'rab (و ا ي ن) do.
 */
export function normalize(s: string): string {
  return bare(s)
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Splits `a *b* c` into marked and plain runs. */
export function marked(s: string): { text: string; mark: boolean }[] {
  return s
    .split(/(\*[^*]+\*)/)
    .filter(Boolean)
    .map((t) => (t.startsWith('*') ? { text: t.slice(1, -1), mark: true } : { text: t, mark: false }));
}

/** Reading direction: any Latin letter means the sentence itself is not Arabic. */
export const dirOf = (s: string): 'rtl' | 'ltr' => (/[a-z]/i.test(s) ? 'ltr' : 'rtl');

/**
 * Arabic inside a sentence of another language: `«…»` as a whole, or words joined
 * by nothing but a space or an Arabic comma. Blanks (`\ue000` and up, see
 * `clozeGroups`) count as Arabic words.
 */
const WORD = '(?:«[^»]*»|[\\u0600-\\u060b\\u060d-\\u061a\\u061c-\\u06ff\\ue000-\\uf8ff]+)';
const ARABIC = new RegExp(`${WORD}(?:،? ?${WORD})*`, 'g');

/**
 * Whether what stands between two Arabic phrases belongs to the Arabic, so that both
 * are read right to left as one: a choice of endings (`خَالِدًا / خَالِدٌ`), a gap
 * (`إِمَّا … وَإِمَّا`) or a pattern (`فعل + فاعل`). All else (`, : . — → •`) belongs to
 * the sentence around them, and the phrases follow each other from left to right.
 */
function joins(s: string, from: number, to: number): boolean {
  const gap = s.slice(from, to);
  if (/^ ?\/ ?$/.test(gap)) return true;
  // Between two quotations the dots are the author's, who leaves something out.
  if (gap === ' … ') return !(s[from - 1] === '»' && s[to] === '«');
  // `مَا + أَجْمَلَ + a noun` runs from left to right, like its last part.
  if (gap === ' + ') return !/[a-z]/i.test(formula(s, from));
  return false;
}

/** The whole `a + b + c` around a place in the text, up to the nearest punctuation. */
function formula(s: string, at: number): string {
  const before = s.slice(0, at).match(/[^.,:;!?()“”—→•\n]*$/)![0];
  const after = s.slice(at).match(/^[^.,:;!?()“”—→•\n]*/)![0];
  return before + after;
}

/** `!` or `…` that ends an Arabic example, which is known by the dash before its translation. */
const ENDING = /^(?:!| ?…)(?= —)|^ ?…(?=\?)/;

/** Cuts a text into Arabic and other pieces. In a right-to-left text all is one piece. */
export function pieces(s: string, dir = dirOf(s)): { text: string; arabic: boolean; start: number }[] {
  if (dir === 'rtl') return [{ text: s, arabic: true, start: 0 }];
  const spans: { from: number; to: number }[] = [];
  for (const { index: from, 0: text } of s.matchAll(ARABIC)) {
    const last = spans.at(-1);
    const to = from + text.length;
    if (last && joins(s, last.to, from)) last.to = to;
    else spans.push({ from, to });
  }
  const out: { text: string; arabic: boolean; start: number }[] = [];
  let at = 0;
  for (const { from, to } of spans) {
    const end = to + (s.slice(to).match(ENDING)?.[0].length ?? 0);
    if (from > at) out.push({ text: s.slice(at, from), arabic: false, start: at });
    out.push({ text: s.slice(from, end), arabic: true, start: from });
    at = end;
  }
  if (at < s.length) out.push({ text: s.slice(at), arabic: false, start: at });
  return out;
}

/** Splits rich text into Arabic and other pieces, each with its `**bold**` runs. */
export function mixed(s: string, dir = dirOf(s)): { arabic: boolean; runs: { text: string; bold: boolean }[] }[] {
  const bits = s.split('**');
  const plain = bits.join('');
  return pieces(plain, dir).map(({ text, arabic, start }) => {
    const runs: { text: string; bold: boolean }[] = [];
    let at = 0;
    bits.forEach((bit, i) => {
      const run = text.slice(Math.max(0, at - start), Math.max(0, at + bit.length - start));
      if (run) runs.push({ text: run, bold: i % 2 === 1 });
      at += bit.length;
    });
    return { arabic, runs };
  });
}

/**
 * The content is written with the Kufan term "خفض", as in the Ajurrumiyyah.
 * These rules give the Basran "جر" for each form; earlier rules win.
 */
const JARR: [RegExp, string][] = [
  [/مَخْفُوض/g, 'مَجْرُور'],
  [/مخفوض/g, 'مجرور'],
  [/خافض/g, 'جارّ'],
  [/خَفْضِ/g, 'جَرِّ'],
  [/([يت])ُخفض/g, '$1ُجرّ'],
  [/خُفض/g, 'جُرّ'],
  [/([يت])خفض/g, '$1جرّ'],
  [/خفضًا/g, 'جرًّا'],
  [/خفضٍ/g, 'جرٍّ'],
  [/خفضت/g, 'جرّت'],
  [/خفض/g, 'جر'],
];

export const toJarr = (s: string): string => JARR.reduce((t, [from, to]) => t.replace(from, to), s);

/** Normalized Arabic text for search: either genitive term (خفض / جر) finds both. */
export const normalizeArabicSearch = (s: string): string => normalize(toJarr(s));

/** Normalized Latin text for search: strips diacritics and transliteration marks ("fāʿil" -> "fail"). */
export const normalizeLatinSearch = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’‘ʿʾ*]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
