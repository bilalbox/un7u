/**
 * Deep Display Context module (plain TypeScript, zero DOM, zero browser globals, zero Svelte runes).
 * Owns device-locale resolution, settings normalization/migration (v1 -> v2),
 * Help Language transitions, genitive terminology formatting, and automatic
 * persistence through the Storage seam (preserving ADR-0001).
 */
import type { Locale } from '../content/types';
import { createMemoryStorage, type Storage } from './storage';
import { toJarr } from './text';

/** A language to turn to while learning in Arabic. */
export type HelpLocale = Exclude<Locale, 'ar'>;
export type Help = HelpLocale | 'none';

export interface Settings {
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

export type SettingsPatch = Partial<Pick<Settings, 'theme' | 'size' | 'harakat' | 'terms'>>;

export interface DisplayContext {
  readonly settings: Readonly<Settings>;
  helpLocale(): HelpLocale | null;
  shownLocale(): Locale;
  pageLocales(): readonly Locale[];
  meaningLocale(): Locale;
  announcedLocale(): Locale | null;
  term(s: string): string;
  chooseLocale(locale: Locale): void;
  chooseHelp(help: Help): void;
  updateSettings(patch: SettingsPatch): void;
  switchLocale(): void;
  backToArabic(): void;
  flush(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export interface OpenDisplayOptions {
  readonly storage?: Storage;
  readonly available: readonly Locale[];
  readonly deviceTag?: string;
}

const DEFAULTS: Omit<Settings, 'locale' | 'localeChosen'> = {
  theme: 'auto',
  size: 0,
  harakat: 'fade',
  terms: 'jarr',
  help: 'none',
  version: 2,
};

/** The device's first language if the app is translated into it, otherwise Arabic. */
export function deviceLocale(tag: string | undefined, available: readonly Locale[]): Locale {
  const language = tag?.toLowerCase().split('-')[0];
  return available.find((l) => l === language) ?? 'ar';
}

/** Normalizes and migrates raw persisted settings data (v1 -> v2) without touching globals. */
export function normalizeSettings(
  raw: unknown,
  available: readonly Locale[],
  deviceTag?: string,
): Settings {
  let saved: Partial<Settings> & { marks?: unknown } =
    raw && typeof raw === 'object' ? { ...(raw as Partial<Settings> & { marks?: unknown }) } : {};
  // Version 1 had the dots to choose, and saved its default term, خفض, without being asked.
  delete saved.marks;
  if (saved.version !== 2) saved = { ...saved, terms: 'jarr', version: 2 };
  if (!saved.help || (saved.help as Locale) === 'ar' || !available.includes(saved.help as Locale)) {
    saved.help = 'none';
  }
  const { locale } = saved;
  // Early versions saved Arabic without being asked, so there only another language was a choice.
  const chosen = saved.localeChosen ?? (locale !== undefined && locale !== 'ar');
  if (chosen && locale && available.includes(locale)) {
    return { ...DEFAULTS, ...saved, locale, localeChosen: true };
  }
  return { ...DEFAULTS, ...saved, locale: deviceLocale(deviceTag, available), localeChosen: false };
}

/** Reads and normalizes Display Context settings through the Storage seam. */
export async function loadSettingsFrom(
  storage: Storage,
  available: readonly Locale[],
  deviceTag?: string,
): Promise<Settings> {
  try {
    const { settings } = await storage.read(['settings']);
    return normalizeSettings(settings, available, deviceTag);
  } catch {
    return normalizeSettings(undefined, available, deviceTag);
  }
}

/** Formats Arabic grammar text using the learner's choice of genitive term. */
export const formatTerm = (s: string, terms: Settings['terms']): string =>
  terms === 'jarr' ? toJarr(s) : s;

/** Builds an in-memory DisplayContext backed by `storage` (no initial async read). */
export function createDisplayContext(
  initial: Settings,
  storage?: Storage,
): DisplayContext {
  let current: Settings = { ...initial };
  let helping = false;
  let announced: Locale | null = null;
  let queue: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const persist = () => {
    if (!storage) return;
    const snapshot: Settings = { ...current };
    queue = queue
      .then(() => storage.write({ replace: { settings: snapshot } }))
      .catch(() => {});
  };

  const helpLocale = (): HelpLocale | null =>
    current.locale === 'ar' && current.help !== 'none' ? current.help : null;

  const shownLocale = (): Locale => (helping && helpLocale()) || current.locale;

  const backToArabic = () => {
    if (!helping && announced === null) return;
    helping = false;
    announced = null;
    emit();
  };

  return {
    get settings(): Readonly<Settings> {
      return current;
    },
    helpLocale,
    shownLocale,
    pageLocales: () => [current.locale, helpLocale()].filter((l): l is Locale => l !== null),
    meaningLocale: () => helpLocale() ?? current.locale,
    announcedLocale: () => announced,
    term: (s: string) => formatTerm(s, current.terms),
    chooseLocale(locale: Locale) {
      current = { ...current, locale, localeChosen: true };
      helping = false;
      announced = null;
      persist();
      emit();
    },
    chooseHelp(help: Help) {
      current = { ...current, help, localeChosen: true };
      helping = false;
      announced = null;
      persist();
      emit();
    },
    updateSettings(patch: SettingsPatch) {
      current = { ...current, ...patch };
      persist();
      emit();
    },
    switchLocale() {
      if (!helpLocale()) return;
      helping = !helping;
      announced = shownLocale();
      emit();
    },
    backToArabic,
    flush: () => queue,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Hydrates and opens a plain-TS Display Context behind the Storage seam. */
export async function openDisplayContext(options: OpenDisplayOptions): Promise<DisplayContext> {
  const storage = options.storage ?? createMemoryStorage();
  const initial = await loadSettingsFrom(storage, options.available, options.deviceTag);
  return createDisplayContext(initial, storage);
}
