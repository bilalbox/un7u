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
