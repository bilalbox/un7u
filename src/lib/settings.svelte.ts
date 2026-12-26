import { locales } from '../content';
import type { Locale } from '../content/types';
import { deviceLocale } from './locale';

/** A language to turn to while learning in Arabic. */
export type HelpLocale = Exclude<Locale, 'ar'>;
export type Help = HelpLocale | 'none';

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
  /** With Arabic only: the language any page can be shown in for a moment. */
  help: Help;
  /** Which defaults the saved settings were made with. */
  version: 2;
}

const KEY = 'nahw-settings';
const defaults: Omit<Settings, 'locale' | 'localeChosen'> = { theme: 'auto', size: 0, harakat: 'fade', terms: 'jarr', help: 'none', version: 2 };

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
  if (!saved.help || (saved.help as Locale) === 'ar' || !locales.includes(saved.help as Locale)) saved.help = 'none';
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
  backToArabic();
}

/** Sets the help language. It goes with Arabic, so Arabic is now chosen too. */
export function chooseHelp(help: Help): void {
  settings.help = help;
  settings.localeChosen = true;
  backToArabic();
}

// -------------------------------------------------------- language shown now

/** Not saved: every step, question and screen starts in the chosen language. */
const view = $state({ helping: false, announced: null as Locale | null });

/** The help language, if the learner has Arabic with one. */
export const helpLocale = (): HelpLocale | null =>
  settings.locale === 'ar' && settings.help !== 'none' ? settings.help : null;

/** The language of the page as it is now. Everything that is drawn follows it. */
export const shownLocale = (): Locale => (view.helping && helpLocale()) || settings.locale;

/** The languages the page may be shown in; both are loaded, so that a switch is instant. */
export const pageLocales = (): Locale[] => [settings.locale, helpLocale()].filter((l) => l !== null);

/** The language that meanings of words are given in; Arabic if there is none. */
export const meaningLocale = (): Locale => helpLocale() ?? settings.locale;

/** Shows the page in the help language, or in Arabic again. */
export function switchLocale(): void {
  if (!helpLocale()) return;
  view.helping = !view.helping;
  view.announced = shownLocale();
}

/** For the next step, question or screen. */
export function backToArabic(): void {
  view.helping = false;
  view.announced = null;
}

/** The language just switched to, for screen readers. */
export const announcedLocale = (): Locale | null => view.announced;

/** Applies settings to the page and stores them; call inside an effect. */
export function applySettings(): void {
  const root = document.documentElement;
  const theme = settings.theme === 'auto' ? outerTheme : settings.theme;
  if (theme) root.dataset['theme'] = theme;
  else delete root.dataset['theme'];
  root.lang = shownLocale();
  root.dir = shownLocale() === 'ar' ? 'rtl' : 'ltr';
  root.dataset['size'] = String(settings.size);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is blocked; settings last until the page closes.
  }
}
