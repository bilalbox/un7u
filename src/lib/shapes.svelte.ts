/** Lazy loader for `virtual:shapes` outlines; keeps Svelte reactivity out of `signed.ts`. */
import type { Shapes } from './signed';

let loaded = $state.raw<Shapes>();
let loading = false;

/** The outlines, once they are there; asking for them starts the loading. */
export function shapes(): Shapes | undefined {
  if (!loading) {
    loading = true;
    void import('virtual:shapes').then(
      (m) => (loaded = m.default),
      () => (loading = false),
    );
  }
  return loaded;
}
