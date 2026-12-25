import type { Locale } from '../content/types';

/** The device's first language if the app is translated into it, otherwise Arabic. */
export function deviceLocale(tag: string | undefined, available: readonly Locale[]): Locale {
  const language = tag?.toLowerCase().split('-')[0];
  return available.find((l) => l === language) ?? 'ar';
}
