/**
 * Thin Svelte 5 reactive Display Context adapter over `display.ts` and the
 * shared `appStorage` seam. Performs zero DOM reads or writes on import.
 */
import { locales } from '../content';
import type { Locale } from '../content/types';
import {
  formatTerm,
  loadSettingsFrom,
  normalizeSettings,
  type Help,
  type HelpLocale,
  type Settings,
} from './display';
import { appStorage } from './progress.svelte';
import type { Storage } from './storage';

export type { Help, HelpLocale, Settings };

export const settings = $state<Settings>(
  normalizeSettings(undefined, locales, globalThis.navigator?.language),
);

let activeStorage: Storage = appStorage;
let loaded = false;

/** Hydrates Display Context settings through the Storage seam (called in `main.ts` before mount). */
export async function loadDisplay(storage: Storage = appStorage): Promise<void> {
  activeStorage = storage;
  const next = await loadSettingsFrom(storage, locales, globalThis.navigator?.language);
  Object.assign(settings, next);
  loaded = true;
}

/** Persists the current settings snapshot through the Storage seam. */
export function persistSettings(storage: Storage = activeStorage): void {
  if (!loaded) return;
  void storage.write({ replace: { settings: { ...settings } } }).catch(() => {});
}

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

/** Text with the learner's choice of genitive term. Not for the matn or quoted sentences. */
export const term = (s: string): string => formatTerm(s, settings.terms);
