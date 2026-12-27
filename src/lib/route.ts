/**
 * Pure hash-routing codec and Route -> SessionMode resolution (plain TypeScript,
 * zero browser globals, zero Svelte runes).
 */
import type { Collection, Lesson } from '../content/types';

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

export type SessionMode =
  | { readonly kind: 'lesson'; readonly lesson: Lesson }
  | { readonly kind: 'lesson-drill'; readonly lesson: Lesson }
  | { readonly kind: 'review' }
  | { readonly kind: 'drill'; readonly collection: Collection }
  | { readonly kind: 'free'; readonly from: Collection | 'found'; readonly query?: string }
  | { readonly kind: 'practice'; readonly query?: string };

export const HOME_ROUTE: Route = { name: 'home' };

const withQuery = (base: string, query: string): string => {
  const trimmed = query.trim();
  return trimmed ? `${base}?q=${encodeURIComponent(trimmed)}` : base;
};

/** Parses a browser hash (`#lesson-kalam`, `examples?q=...`) into a typed Route. */
export function parseHash(raw: string): Route {
  const hash = raw.startsWith('#') ? raw.slice(1) : raw;
  const qIndex = hash.indexOf('?');
  const path = qIndex >= 0 ? hash.slice(0, qIndex) : hash;
  const query = qIndex >= 0 ? (new URLSearchParams(hash.slice(qIndex + 1)).get('q') ?? '').trim() : '';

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
  return HOME_ROUTE;
}

/** Formats a typed Route into a hash fragment (`#home`, `#lesson-kalam`, `#examples?q=...`). */
export function formatHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#home';
    case 'lesson':
      return `#lesson-${route.id}`;
    case 'quiz':
      return `#quiz-${route.id}`;
    case 'lesson-drill':
      return `#drill-lesson-${route.id}`;
    case 'drill':
      return `#drill-${route.collection}`;
    case 'try':
      return route.from === 'found' ? `#${withQuery('try-found', route.query)}` : `#try-${route.from}`;
    case 'examples':
      return `#${withQuery('examples', route.query)}`;
    case 'practice':
      return `#${withQuery('practice', route.query)}`;
    case 'review':
      return '#review';
    case 'drills':
      return '#drills';
    case 'words':
      return '#words';
    case 'words-review':
      return '#words-review';
    case 'options':
      return '#options';
  }
}

/** Alias for `formatHash`, for clean `<a href={href(route)}>` usage in screens. */
export const href = formatHash;

/** Maps a practice/quiz Route into its typed SessionMode, or `null` if non-session or unknown lesson. */
export function routeToSessionMode(
  route: Route,
  getLesson: (id: string) => Lesson | undefined,
): SessionMode | null {
  switch (route.name) {
    case 'drill':
      return { kind: 'drill', collection: route.collection };
    case 'try':
      return { kind: 'free', from: route.from, query: route.query };
    case 'practice':
      return { kind: 'practice', query: route.query };
    case 'review':
      return { kind: 'review' };
    case 'lesson-drill': {
      const lesson = getLesson(route.id);
      return lesson ? { kind: 'lesson-drill', lesson } : null;
    }
    case 'quiz': {
      const lesson = getLesson(route.id);
      return lesson ? { kind: 'lesson', lesson } : null;
    }
    default:
      return null;
  }
}
