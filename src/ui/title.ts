import type { Lesson } from '../content/types';
import type { Route } from '../lib/route';
import type { Strings } from '.';

export interface TitleContext {
  readonly ui: Strings;
  readonly term: (s: string) => string;
}

/** What the browser tab and screen readers call the screen; every screen has its own. */
export function screenTitle(at: Route, lesson: Lesson | undefined, ctx: TitleContext): string {
  const name = screenName(at, lesson, ctx);
  return name ? `${name} | ${ctx.ui.appName}` : ctx.ui.appName;
}

function screenName(at: Route, lesson: Lesson | undefined, { ui, term }: TitleContext): string {
  switch (at.name) {
    case 'home':
      return '';
    case 'options':
      return ui.settings;
    case 'drills':
      return ui.drills;
    case 'drill':
      return `${ui.drills}: ${ui.collections[at.collection]}`;
    case 'try':
      return `${ui.tryAny}: ${at.from === 'found' ? ui.examples : ui.collections[at.from]}`;
    case 'examples':
      return ui.examples;
    case 'practice':
      return `${ui.practise}: ${ui.examples}`;
    case 'review':
      return ui.reviewTitle;
    case 'words':
      return ui.vocab;
    case 'words-review':
      return ui.vocabReviewTitle;
    case 'lesson':
      return lesson ? term(lesson.title) : ui.notFound;
    case 'quiz':
      return lesson ? `${ui.quiz}: ${term(lesson.title)}` : ui.notFound;
    case 'lesson-drill':
      return lesson ? `${ui.practiseLesson}: ${term(lesson.title)}` : ui.notFound;
  }
}
