import type { Collection } from '../content/types';

/** Hash routes (`#lesson-kalam`), so the app works from any folder and offline. */

export type Route =
  | { name: 'home' }
  | { name: 'lesson'; id: string }
  | { name: 'quiz'; id: string }
  | { name: 'review' }
  | { name: 'drills' }
  | { name: 'drill'; collection: Collection }
  | { name: 'options' };

export type Path = '' | 'drills' | `drill-${Collection}` | 'review' | 'options' | `lesson-${string}` | `quiz-${string}`;

export function go(path: Path): void {
  location.hash = path;
}

function parse(hash: string): Route {
  const [, name, id] = /^#?(lesson|quiz)-(.+)$/.exec(hash) ?? [];
  if (name && id) return { name: name as 'lesson' | 'quiz', id };
  if (hash === '#review') return { name: 'review' };
  if (hash === '#drills') return { name: 'drills' };
  const drill = /^#drill-(quran|hadith|hikam)$/.exec(hash);
  if (drill) return { name: 'drill', collection: drill[1] as Collection };
  if (hash === '#options') return { name: 'options' };
  return { name: 'home' };
}

let current = $state.raw<Route>(parse(location.hash));
window.addEventListener('hashchange', () => {
  current = parse(location.hash);
  window.scrollTo(0, 0);
});

export const route = (): Route => current;
