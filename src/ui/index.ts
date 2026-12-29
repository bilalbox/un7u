import { UNITS, titleGlosses } from '../content';
import type { Lesson, Locale } from '../content/types';
import type { NumberSpec } from '../lib/numbers';
import type { QuestionPrompt } from '../lib/question';
import { shownLocale } from '../lib/display.svelte';
import { ar } from './ar';
import { en } from './en';
import { id } from './id';

export type Strings = typeof ar;

const dictionaries: Partial<Record<Locale, Strings>> = { ar, en, id };

export const LANGUAGE_NAMES: Record<Locale, string> = {
  ar: 'العربية',
  en: 'English',
  id: 'Bahasa Indonesia',
};

export const stringsFor = (locale: Locale): Strings => dictionaries[locale] ?? ar;

/** Interface text in the language shown now; Arabic where there is no dictionary. */
export const ui = new Proxy({} as Strings, {
  get: (_, key) => stringsFor(shownLocale())[key as keyof Strings],
});

/** A title in Arabic and, in another language, what it means. `Title.svelte` shows it. */
export interface TitlePair {
  readonly ar: string;
  readonly gloss?: string;
}

const pair = (arabic: string, gloss: string | undefined, locale: Locale): TitlePair =>
  locale === 'ar' || !gloss ? { ar: arabic } : { ar: arabic, gloss };

/** A title the interface names: `uiTitle((s) => s.drills)`. `pick` is also told the language, for a name within it. */
export const uiTitle = (pick: (s: Strings, locale: Locale) => string, locale: Locale = shownLocale()): TitlePair =>
  pair(pick(ar, 'ar'), pick(stringsFor(locale), locale), locale);

export const lessonTitle = (lesson: Pick<Lesson, 'id' | 'title'>, locale: Locale = shownLocale()): TitlePair =>
  pair(lesson.title, locale === 'ar' ? undefined : titleGlosses.lessons[lesson.id]?.[locale], locale);

export const unitTitle = (unit: number, locale: Locale = shownLocale()): TitlePair =>
  pair(UNITS[unit] ?? '', locale === 'ar' ? undefined : titleGlosses.units[unit]?.[locale], locale);

/** The title of an explanation card, whose Arabic is in `ar.json`. */
export const cardTitle = (arabic: string, translated: string, locale: Locale = shownLocale()): TitlePair =>
  pair(arabic, translated, locale);

/** One language of a title, for a sentence in that language. */
export const titleIn = ({ ar: arabic, gloss }: TitlePair, locale: Locale): string =>
  locale === 'ar' ? arabic : (gloss ?? arabic);

/** Two titles as one, such as a lesson and the mode it is practised in. */
export const joinTitles = (a: TitlePair, b: TitlePair): TitlePair => ({
  ar: `${a.ar} — ${b.ar}`,
  ...(a.gloss && b.gloss && { gloss: `${a.gloss} — ${b.gloss}` }),
});

/** Resolves a typed QuestionPrompt against the active Display Context language. */
export function resolvePrompt(prompt: QuestionPrompt | null, strings: Strings = ui): string {
  if (!prompt) return '';
  if (prompt.kind === 'literal') return prompt.text;
  if (prompt.kind === 'findIrab') return strings.prompts.findIrab(prompt.irab);
  return prompt.key === 'wordMeaning' ? strings.wordMeaning : strings.prompts[prompt.key];
}

/** A number in the digits of the language shown now. */
export const digits = (n: number): string =>
  n.toLocaleString(shownLocale() === 'ar' ? 'ar-EG' : 'en', { useGrouping: false });

/** What a number drill asks for. In Arabic the noun is named as it is listed, so as not to give away its form. */
export function numberPrompt({ value, noun, mode, order }: NumberSpec): string {
  const n = digits(value);
  if (mode === 'year-sana') return ui.numbers.promptYearSana(n);
  if (mode === 'year-aam') return ui.numbers.promptYearAam(n);
  const locale = shownLocale();
  const one = value === 1 || mode === 'ordinal';
  const name = locale === 'ar' ? noun.label : (one ? noun.gloss : noun.pluralGloss)[locale];
  return mode === 'ordinal' ? ui.numbers.promptOrdinal(n, name) : ui.numbers.promptCardinal(n, name, order);
}

/** A share from 0 to 1 as whole percent: any start shows, and 100% only when it is full. */
export const wholePercent = (share: number): number =>
  share > 0 ? Math.max(1, Math.floor(share * 100 + 1e-9)) : 0;

const inPercent = (n: number, signDisplay: 'auto' | 'always'): string =>
  (n / 100).toLocaleString(shownLocale() === 'ar' ? 'ar-EG' : 'en', { style: 'percent', signDisplay });

export const percent = (share: number): string => inPercent(wholePercent(share), 'auto');

/** What was gained between two shares, as "+3%". */
export const gain = (from: number, to: number): string =>
  inPercent(wholePercent(to) - wholePercent(from), 'always');
