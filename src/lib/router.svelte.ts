import type { Collection } from '../content/types';
import { backToArabic } from './settings.svelte';

/** Hash routes (`#lesson-kalam`), so the app works from any folder and offline. */

export type Route =
  | { name: 'home' }
  | { name: 'lesson'; id: string }
  | { name: 'quiz'; id: string }
  | { name: 'try'; from: Collection | 'found' }
  | { name: 'review' }
  | { name: 'drills' }
  | { name: 'examples' }
  | { name: 'practice' }
  | { name: 'drill'; collection: Collection }
  | { name: 'options' };

export type Path = '' | 'drills' | 'examples' | 'practice' | `drill-${Collection}` | `try-${Collection | 'found'}` | 'review' | 'options' | `lesson-${string}` | `quiz-${string}`;

export function go(path: Path): void {
  location.hash = path;
}

function parse(hash: string): Route {
  const [, name, id] = /^#?(lesson|quiz)-(.+)$/.exec(hash) ?? [];
  if (name && id) return { name: name as 'lesson' | 'quiz', id };
  if (hash === '#review') return { name: 'review' };
  if (hash === '#drills') return { name: 'drills' };
  if (hash === '#examples') return { name: 'examples' };
  if (hash === '#practice') return { name: 'practice' };
  const drill = /^#drill-(quran|hadith|hikam)$/.exec(hash);
  if (drill) return { name: 'drill', collection: drill[1] as Collection };
  const free = /^#try-(quran|hadith|hikam|found)$/.exec(hash);
  if (free) return { name: 'try', from: free[1] as Collection | 'found' };
  if (hash === '#options') return { name: 'options' };
  return { name: 'home' };
}

let current = $state.raw<Route>(parse(location.hash));
window.addEventListener('hashchange', () => {
  backToArabic();
  current = parse(location.hash);
  window.scrollTo(0, 0);
});

export const route = (): Route => current;
