import type { Lesson, Locale } from '../content/types';
import type { Route } from '../lib/route';
import { lessonTitle, titleIn, uiTitle, type Strings, type TitlePair } from '.';

export interface TitleContext {
  readonly locale: Locale;
  readonly term: (s: string) => string;
}

/**
 * What the browser tab and screen readers call the screen; every screen has its own. In Arabic,
 * then in the language of the page, as the titles on the screen are.
 */
export function screenTitle(at: Route, lesson: Lesson | undefined, { locale, term }: TitleContext): string {
  const app = uiTitle((s) => s.appName, 'ar').ar;
  if (at.name === 'home') return app;
  const { ar, gloss } = screenName(at, lesson, locale);
  return `${term(gloss ? `${ar} · ${gloss}` : ar)} | ${app}`;
}

function screenName(at: Route, lesson: Lesson | undefined, locale: Locale): TitlePair {
  return uiTitle((s, l) => nameIn(s, at, lesson && titleIn(lessonTitle(lesson, l), l)), locale);
}

function nameIn(s: Strings, at: Route, lesson: string | undefined): string {
  const style = 'style' in at && at.style && at.style !== 'mixed' ? ` — ${s.drillStyles[at.style]}` : '';
  switch (at.name) {
    case 'home':
      return '';
    case 'options':
      return s.settings;
    case 'drills':
      return s.drills;
    case 'drill':
      return `${s.drills}: ${s.collections[at.collection]}${style}`;
    case 'drill-numbers':
      return `${s.drills}: ${s.numbers.title}`;
    case 'try-numbers':
      return s.numbers.tryButton;
    case 'try':
      return `${s.tryAny}: ${at.from === 'found' ? s.examples : s.collections[at.from]}${style}`;
    case 'examples':
      return s.examples;
    case 'practice':
      return `${s.practise}: ${s.examples}`;
    case 'review':
      return s.reviewTitle;
    case 'words':
      return s.vocab;
    case 'words-review':
      return s.vocabReviewTitle;
    case 'lesson':
      return lesson ?? s.notFound;
    case 'quiz':
      return lesson ? `${s.quiz}: ${lesson}` : s.notFound;
    case 'lesson-drill':
      return lesson ? `${s.practiseLesson}: ${lesson}${style}` : s.notFound;
  }
}
