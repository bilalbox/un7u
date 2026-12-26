import { SvelteSet } from 'svelte/reactivity';

/** The ways to answer that have a short animation, shown until the learner has answered one. */
export type Way = 'choice' | 'find' | 'cloze' | 'type' | 'roles' | 'endings';

const KEY = 'nahw-hints';
const learned = new SvelteSet<string>();

try {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  if (Array.isArray(saved)) for (const way of saved) learned.add(String(way));
} catch {
  // Storage is blocked or damaged: every way is shown again.
}

export const isLearned = (way: Way): boolean => learned.has(way);

export function learn(way: Way): void {
  if (learned.has(way)) return;
  learned.add(way);
  try {
    localStorage.setItem(KEY, JSON.stringify([...learned]));
  } catch {
    // Storage is blocked; it lasts until the page closes.
  }
}
