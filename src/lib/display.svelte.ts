/**
 * Thin Svelte 5 reactive adapter over the plain-TypeScript Display Context core.
 * Performs zero DOM reads or writes on import and never imports `progress.svelte.ts`.
 */
import { locales } from '../content';
import type { Locale } from '../content/types';
import {
  createDisplayContext,
  normalizeSettings,
  openDisplayContext,
  type DisplayContext,
  type Help,
  type HelpLocale,
  type Settings,
  type SettingsPatch,
} from './display';
import { createBrowserStorage, type Storage } from './storage';

export type { DisplayContext, Help, HelpLocale, Settings, SettingsPatch };

let core: DisplayContext = createDisplayContext(
  normalizeSettings(undefined, locales, globalThis.navigator?.language),
);
let ver = $state(0);
let unsub: (() => void) | null = null;

function bind(next: DisplayContext): void {
  unsub?.();
  core = next;
  unsub = core.subscribe(() => {
    ver++;
  });
  ver++;
}

bind(core);

/** Hydrates Display Context through the Storage seam (called in `main.ts` before mount). */
export async function loadDisplay(storage: Storage = createBrowserStorage()): Promise<DisplayContext> {
  const hydrated = await openDisplayContext({
    storage,
    available: locales,
    deviceTag: globalThis.navigator?.language,
  });
  bind(hydrated);
  return hydrated;
}

/** Reactive read-only view of persisted Display Context settings. */
export const settings: Readonly<Settings> = new Proxy({} as Settings, {
  get(_, prop: keyof Settings) {
    void ver;
    return core.settings[prop];
  },
});

export const chooseLocale = (locale: Locale): void => core.chooseLocale(locale);
export const chooseHelp = (help: Help): void => core.chooseHelp(help);
export const updateSettings = (patch: SettingsPatch): void => core.updateSettings(patch);

export const helpLocale = (): HelpLocale | null => {
  void ver;
  return core.helpLocale();
};

export const shownLocale = (): Locale => {
  void ver;
  return core.shownLocale();
};

export const pageLocales = (): readonly Locale[] => {
  void ver;
  return core.pageLocales();
};

export const meaningLocale = (): Locale => {
  void ver;
  return core.meaningLocale();
};

export const switchLocale = (): void => core.switchLocale();
export const backToArabic = (): void => core.backToArabic();

export const announcedLocale = (): Locale | null => {
  void ver;
  return core.announcedLocale();
};

export const term = (s: string): string => {
  void ver;
  return core.term(s);
};
