/**
 * Pure hash-routing codec and Route -> SessionMode resolution (plain TypeScript,
 * zero browser globals, zero Svelte runes).
 */
import type { Collection, Lesson } from '../content/types';
import type { DrillStyle } from './passage-drill';

export type { DrillStyle };

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'lesson'; readonly id: string }
  | { readonly name: 'quiz'; readonly id: string }
  | { readonly name: 'try'; readonly from: Collection | 'found'; readonly query: string; readonly style?: DrillStyle }
  | { readonly name: 'review' }
  | { readonly name: 'drills' }
  | { readonly name: 'examples'; readonly query: string }
  | { readonly name: 'practice'; readonly query: string }
  | { readonly name: 'drill'; readonly collection: Collection; readonly style?: DrillStyle }
  | { readonly name: 'drill-numbers' }
  | { readonly name: 'try-numbers' }
  | { readonly name: 'lesson-drill'; readonly id: string; readonly style?: DrillStyle }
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

const parseStyle = (raw: string | null): DrillStyle | undefined =>
  raw === 'tape' || raw === 'audit' ? raw : undefined;

const withParams = (base: string, params: { q?: string; style?: DrillStyle }): string => {
  const sp = new URLSearchParams();
  const trimmed = params.q?.trim() ?? '';
  if (trimmed) sp.set('q', trimmed);
  if (params.style && params.style !== 'mixed') sp.set('style', params.style);
  const qs = sp.toString();
  return qs ? `${base}?${qs}` : base;
};

/** Parses a browser hash (`#lesson-kalam`, `drill-quran?style=tape`, `examples?q=...`) into a typed Route. */
export function parseHash(raw: string): Route {
  const hash = raw.startsWith('#') ? raw.slice(1) : raw;
  const qIndex = hash.indexOf('?');
  const path = qIndex >= 0 ? hash.slice(0, qIndex) : hash;
  const params = qIndex >= 0 ? new URLSearchParams(hash.slice(qIndex + 1)) : null;
  const query = (params?.get('q') ?? '').trim();
  const style = parseStyle(params?.get('style') ?? null);

  const [, name, id] = /^(lesson|quiz)-(.+)$/.exec(path) ?? [];
  if (name && id) return { name: name as 'lesson' | 'quiz', id };
  if (path === 'review') return { name: 'review' };
  if (path === 'drills') return { name: 'drills' };
  if (path === 'examples') return { name: 'examples', query };
  if (path === 'practice') return { name: 'practice', query };
  if (path === 'drill-numbers') return { name: 'drill-numbers' };
  if (path === 'try-numbers') return { name: 'try-numbers' };
  const drill = /^drill-(quran|hadith|hikam)$/.exec(path);
  if (drill) {
    return style
      ? { name: 'drill', collection: drill[1] as Collection, style }
      : { name: 'drill', collection: drill[1] as Collection };
  }
  const lessonDrill = /^drill-lesson-(.+)$/.exec(path);
  if (lessonDrill) {
    return style
      ? { name: 'lesson-drill', id: lessonDrill[1]!, style }
      : { name: 'lesson-drill', id: lessonDrill[1]! };
  }
  const free = /^try-(quran|hadith|hikam|found)$/.exec(path);
  if (free) {
    const isFound = free[1] === 'found';
    const base = { name: 'try' as const, from: free[1] as Collection | 'found', query: isFound ? query : '' };
    return style && !isFound ? { ...base, style } : base;
  }
  if (path === 'words') return { name: 'words' };
  if (path === 'words-review') return { name: 'words-review' };
  if (path === 'options') return { name: 'options' };
  return HOME_ROUTE;
}

/** Formats a typed Route into a hash fragment (`#home`, `#drill-quran?style=tape`, `#examples?q=...`). */
export function formatHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#home';
    case 'lesson':
      return `#lesson-${route.id}`;
    case 'quiz':
      return `#quiz-${route.id}`;
    case 'lesson-drill':
      return `#${withParams(`drill-lesson-${route.id}`, { style: route.style })}`;
    case 'drill-numbers':
      return '#drill-numbers';
    case 'try-numbers':
      return '#try-numbers';
    case 'drill':
      return `#${withParams(`drill-${route.collection}`, { style: route.style })}`;
    case 'try':
      return `#${withParams(`try-${route.from}`, { q: route.from === 'found' ? route.query : '', style: route.from === 'found' ? undefined : route.style })}`;
    case 'examples':
      return `#${withParams('examples', { q: route.query })}`;
    case 'practice':
      return `#${withParams('practice', { q: route.query })}`;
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
      if (route.style === 'tape' || route.style === 'audit') return null;
      return { kind: 'drill', collection: route.collection };
    case 'try':
      if (route.from !== 'found' && (route.style === 'tape' || route.style === 'audit')) return null;
      return { kind: 'free', from: route.from, query: route.query };
    case 'practice':
      return { kind: 'practice', query: route.query };
    case 'review':
      return { kind: 'review' };
    case 'lesson-drill': {
      if (route.style === 'tape' || route.style === 'audit') return null;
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
