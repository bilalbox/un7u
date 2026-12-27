/**
 * Thin Svelte 5 browser hash adapter over `route.ts`.
 * Resets temporary Help Language and scrolls to top on hash navigation.
 */
import { backToArabic } from './display.svelte';
import { formatHash, parseHash, type Route } from './route';

export function go(to: Route): void {
  location.hash = to.name === 'home' ? '' : formatHash(to).slice(1);
}

/** Updates the URL hash in place without triggering a full screen remount. */
export function replaceHash(to: Route): void {
  if (typeof history !== 'undefined' && typeof location !== 'undefined') {
    const next = formatHash(to);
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
