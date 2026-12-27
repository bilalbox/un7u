import type { Collection } from '../content/types';
import { backToArabic } from './display.svelte';

/** Hash routes (`#lesson-kalam`, `#practice?q=...`), so the app works from any folder and offline. */

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'lesson'; readonly id: string }
  | { readonly name: 'quiz'; readonly id: string }
  | { readonly name: 'try'; readonly from: Collection | 'found'; readonly query: string }
  | { readonly name: 'review' }
  | { readonly name: 'drills' }
  | { readonly name: 'examples'; readonly query: string }
  | { readonly name: 'practice'; readonly query: string }
  | { readonly name: 'drill'; readonly collection: Collection }
  | { readonly name: 'lesson-drill'; readonly id: string }
  | { readonly name: 'words' }
  | { readonly name: 'words-review' }
  | { readonly name: 'options' };

export type Path =
  | ''
  | 'drills'
  | 'examples'
  | `examples?q=${string}`
  | 'practice'
  | `practice?q=${string}`
  | `drill-${Collection}`
  | `drill-lesson-${string}`
  | `try-${Collection | 'found'}`
  | `try-found?q=${string}`
  | 'review'
  | 'words'
  | 'words-review'
  | 'options'
  | `lesson-${string}`
  | `quiz-${string}`;

const withQuery = (base: 'examples' | 'practice' | 'try-found', query: string): Path => {
  const trimmed = query.trim();
  return (trimmed ? `${base}?q=${encodeURIComponent(trimmed)}` : base) as Path;
};

export const examplesPath = (query = ''): Path => withQuery('examples', query);
export const practicePath = (query = ''): Path => withQuery('practice', query);
export const tryFoundPath = (query = ''): Path => withQuery('try-found', query);

export function parseHash(raw: string): Route {
  const hash = raw.startsWith('#') ? raw.slice(1) : raw;
  const qIndex = hash.indexOf('?');
  const path = qIndex >= 0 ? hash.slice(0, qIndex) : hash;
  const query = qIndex >= 0 ? new URLSearchParams(hash.slice(qIndex + 1)).get('q') ?? '' : '';

  const [, name, id] = /^(lesson|quiz)-(.+)$/.exec(path) ?? [];
  if (name && id) return { name: name as 'lesson' | 'quiz', id };
  if (path === 'review') return { name: 'review' };
  if (path === 'drills') return { name: 'drills' };
  if (path === 'examples') return { name: 'examples', query };
  if (path === 'practice') return { name: 'practice', query };
  const drill = /^drill-(quran|hadith|hikam)$/.exec(path);
  if (drill) return { name: 'drill', collection: drill[1] as Collection };
  const lessonDrill = /^drill-lesson-(.+)$/.exec(path);
  if (lessonDrill) return { name: 'lesson-drill', id: lessonDrill[1]! };
  const free = /^try-(quran|hadith|hikam|found)$/.exec(path);
  if (free) return { name: 'try', from: free[1] as Collection | 'found', query: free[1] === 'found' ? query : '' };
  if (path === 'words') return { name: 'words' };
  if (path === 'words-review') return { name: 'words-review' };
  if (path === 'options') return { name: 'options' };
  return { name: 'home' };
}

export function go(path: Path): void {
  location.hash = path;
}

/** Updates the URL hash query in place without triggering a full screen remount. */
export function replaceHash(path: Path): void {
  if (typeof history !== 'undefined' && typeof location !== 'undefined') {
    const next = path ? `#${path}` : '#home';
    if (location.hash !== next) history.replaceState(null, '', next);
  }
}

let current = $state.raw<Route>(parseHash(typeof location !== 'undefined' ? location.hash : ''));
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    backToArabic();
    current = parseHash(location.hash);
    window.scrollTo(0, 0);
  });
}

export const route = (): Route => current;
