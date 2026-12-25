import type { Locale } from '../content/types';
import { settings } from '../lib/settings.svelte';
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

/** Interface text in the chosen language; Arabic where there is no dictionary. */
export const ui = new Proxy({} as Strings, {
  get: (_, key) => (dictionaries[settings.locale] ?? ar)[key as keyof Strings],
});

/** A number in the digits of the chosen language. */
export const digits = (n: number): string =>
  n.toLocaleString(settings.locale === 'ar' ? 'ar-EG' : 'en', { useGrouping: false });

/** A share from 0 to 1 as whole percent: any start shows, and 100% only when it is full. */
export const wholePercent = (share: number): number =>
  share > 0 ? Math.max(1, Math.floor(share * 100 + 1e-9)) : 0;

const inPercent = (n: number, signDisplay: 'auto' | 'always'): string =>
  (n / 100).toLocaleString(settings.locale === 'ar' ? 'ar-EG' : 'en', { style: 'percent', signDisplay });

export const percent = (share: number): string => inPercent(wholePercent(share), 'auto');

/** What was gained between two shares, as "+3%". */
export const gain = (from: number, to: number): string =>
  inPercent(wholePercent(to) - wholePercent(from), 'always');
