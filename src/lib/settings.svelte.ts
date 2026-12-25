import { locales } from '../content';
import type { Locale } from '../content/types';

interface Settings {
  theme: 'auto' | 'light' | 'dark';
  /** Text size step: 0 normal, 1 large, 2 largest. */
  size: 0 | 1 | 2;
  /** Hide vowel marks little by little as questions become known, or never. */
  harakat: 'fade' | 'full';
  /** Name of the genitive: the matn's خفض or the more common جر. */
  terms: 'khafd' | 'jarr';
  /** Language of the interface, explanations and questions. */
  locale: Locale;
}

const KEY = 'nahw-settings';
const defaults: Settings = { theme: 'auto', size: 0, harakat: 'fade', terms: 'khafd', locale: 'ar' };

function read(): Settings {
  try {
    const s = { ...defaults, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
    return locales.includes(s.locale) ? s : { ...s, locale: 'ar' };
  } catch {
    return { ...defaults };
  }
}

/** A theme chosen by a page that embeds the app; followed while ours is "auto". */
const outerTheme = globalThis.document?.documentElement.dataset['theme'];

export const settings = $state<Settings>(read());

/** Applies settings to the page and stores them; call inside an effect. */
export function applySettings(): void {
  const root = document.documentElement;
  const theme = settings.theme === 'auto' ? outerTheme : settings.theme;
  if (theme) root.dataset['theme'] = theme;
  else delete root.dataset['theme'];
  root.lang = settings.locale;
  root.dir = settings.locale === 'ar' ? 'rtl' : 'ltr';
  root.dataset['size'] = String(settings.size);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is blocked; settings last until the page closes.
  }
}
