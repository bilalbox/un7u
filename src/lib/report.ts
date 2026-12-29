/**
 * The email a learner sends to report a mistake (plain TypeScript, zero browser globals,
 * zero Svelte runes): everything in it comes in as arguments.
 */
import type { Locale } from '../content/types';
import type { Settings } from './display';
import { formatHash, type Route } from './route';

export const REPORT_EMAIL = 'dev@23p.dev';

export interface ReportDetails {
  readonly version: string;
  readonly build: 'web' | 'single file';
  readonly route: Route;
  /** What is on the screen, such as `drill/q12-7/3 sign choice`. */
  readonly about: string | null;
  readonly settings: Readonly<Settings>;
  readonly shown: Locale;
  readonly offline: boolean;
  readonly saved: boolean;
  /** `390x844 @3`, or `unknown`. */
  readonly window: string;
  readonly browser: string;
}

/** By code point, so that no character is split. */
const cut = (s: string, length: number): string => [...s].slice(0, length).join('');

const yesNo = (value: boolean): string => (value ? 'yes' : 'no');

/**
 * A `mailto:` link with everything filled in but what is wrong. The details are in English for the
 * developer. The limits keep the link short, because long ones fail in some email apps.
 */
export function reportMailto(details: ReportDetails, words: { reportKeep: string; reportWrite: string }): string {
  const { route, settings } = details;
  // A query is written as plain text after the hash, so that it is not encoded twice.
  const query = 'query' in route ? route.query : '';
  const screen = cut(formatHash('query' in route ? { ...route, query: '' } : route), 80);
  const about = details.about === null ? null : cut(details.about, 80);
  const subject = `Unhu: mistake report (${about ?? screen})`;
  const body = [
    words.reportKeep,
    `App: ${details.version}, ${details.build}`,
    `Screen: ${screen}${query ? ` q=${cut(query, 60)}` : ''}`,
    ...(about === null ? [] : [`Item: ${about}`]),
    `Language: ${settings.locale}, help ${settings.help}, shown ${details.shown}`,
    `Settings: theme ${settings.theme}, text size ${settings.size}, harakat ${settings.harakat}, terms ${settings.terms}`,
    `Offline copy: ${yesNo(details.offline)}`,
    `Progress saved: ${yesNo(details.saved)}`,
    `Window: ${details.window}`,
    `Browser: ${cut(details.browser, 250)}`,
    '',
    words.reportWrite,
  ].join('\r\n');
  // Not URLSearchParams, which writes spaces as `+`.
  return `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
