import { locales } from '../content';
import type { Locale } from '../content/types';
import { deviceLocale } from './locale';

interface Settings {
  theme: 'auto' | 'light' | 'dark';
  /** Text size step: 0 normal, 1 large, 2 largest. */
  size: 0 | 1 | 2;
  /** Hide vowel marks little by little as questions become known, or never. */
  harakat: 'fade' | 'full';
  /** Name of the genitive: the more common جر or the matn's خفض. */
  terms: 'khafd' | 'jarr';
  /** Language of the interface, explanations and questions. */
  locale: Locale;
  /** The learner picked `locale`; otherwise it follows the device on every visit. */
  localeChosen: boolean;
  /** Which defaults the saved settings were made with. */
  version: 2;
}

const KEY = 'nahw-settings';
const defaults: Omit<Settings, 'locale' | 'localeChosen'> = { theme: 'auto', size: 0, harakat: 'fade', terms: 'jarr', version: 2 };

export function readSettings(): Settings {
  let saved: Partial<Settings> & { marks?: unknown } = {};
  try {
    saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Settings>;
  } catch {
    // Storage is blocked or damaged; start from the defaults.
  }
  // Version 1 had the dots to choose, and saved its default term, خفض, without being asked.
  delete saved.marks;
  if (saved.version !== 2) saved = { ...saved, terms: 'jarr', version: 2 };
  const { locale } = saved;
  // Early versions saved Arabic without being asked, so there only another language was a choice.
  const chosen = saved.localeChosen ?? (locale !== undefined && locale !== 'ar');
  if (chosen && locale && locales.includes(locale)) return { ...defaults, ...saved, locale, localeChosen: true };
  return { ...defaults, ...saved, locale: deviceLocale(globalThis.navigator?.language, locales), localeChosen: false };
}

/** A theme chosen by a page that embeds the app; followed while ours is "auto". */
const outerTheme = globalThis.document?.documentElement.dataset['theme'];

export const settings = $state<Settings>(readSettings());

/** Sets the language for good, whatever the device's language is. */
export function chooseLocale(locale: Locale): void {
  settings.locale = locale;
  settings.localeChosen = true;
}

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
