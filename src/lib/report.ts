/**
 * Feedback and mistake-report hand-off links (plain TypeScript, zero browser globals,
 * zero Svelte runes): everything in them comes in as arguments.
 */
import type { Locale } from '../content/types';
import {
  DEFAULT_FEEDBACK_EMAIL,
  feedbackHref,
  feedbackMailto,
  truncateCodePoints,
  type FeedbackContext,
} from '../pwakit/feedback';
import type { Settings } from './display';
import { formatHash, type Route } from './route';

export const REPORT_EMAIL = DEFAULT_FEEDBACK_EMAIL;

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

const yesNo = (value: boolean): string => (value ? 'yes' : 'no');

/** Builds the shared pwakit FeedbackContext from Unhu's screen and learner details. */
export function reportContext(details: ReportDetails): FeedbackContext {
  const { route, settings } = details;
  // A query is written as plain text after the hash, so that it is not encoded twice.
  const query = 'query' in route ? route.query : '';
  const baseScreen = truncateCodePoints(formatHash('query' in route ? { ...route, query: '' } : route), 80);
  const screen = `${baseScreen}${query ? ` q=${truncateCodePoints(query, 60)}` : ''}`;
  const item = details.about === null ? null : truncateCodePoints(details.about, 80);
  return {
    app: 'un7u',
    appName: 'Unhu',
    version: `${details.version}, ${details.build}`,
    screen,
    item,
    lang: details.settings.locale,
    kind: 'issue',
    details: {
      Language: `${settings.locale}, help ${settings.help}, shown ${details.shown}`,
      Settings: `theme ${settings.theme}, text size ${settings.size}, harakat ${settings.harakat}, terms ${settings.terms}`,
      'Offline copy': yesNo(details.offline),
      'Progress saved': yesNo(details.saved),
      Window: details.window,
      Browser: truncateCodePoints(details.browser, 250),
    },
  };
}

/**
 * A `mailto:` link with everything filled in but what is wrong. The details are in English for the
 * developer. The limits keep the link short, because long ones fail in some email apps.
 */
export function reportMailto(details: ReportDetails, words: { reportKeep: string; reportWrite: string }): string {
  const context = reportContext(details);
  return feedbackMailto(context, {
    email: REPORT_EMAIL,
    words: {
      keep: words.reportKeep,
      write: words.reportWrite,
      subject: `Unhu: mistake report (${context.item ?? context.screen})`,
    },
  });
}

/** Hosted feedback URL when online in a web build, or the prefilled `mailto:` fallback otherwise. */
export function reportHref(
  details: ReportDetails,
  words: { reportKeep: string; reportWrite: string },
  options: { online: boolean },
): { href: string; external: boolean } {
  const context = reportContext(details);
  return feedbackHref(context, {
    online: options.online,
    standalone: details.build === 'single file',
    email: REPORT_EMAIL,
    words: {
      keep: words.reportKeep,
      write: words.reportWrite,
      subject: `Unhu: mistake report (${context.item ?? context.screen})`,
    },
  });
}
