/**
 * Takes the focus when a new screen or question appears, so that a screen reader reads
 * it. Only when the focus was lost with what it was on, and never on a cold load.
 */
import { tick } from 'svelte';

const isLost = (): boolean => !document.activeElement || document.activeElement === document.body;

/** Attach with `{@attach arrive}` to an element that has `tabindex="-1"`. */
export function arrive(node: HTMLElement): void {
  // Browsers that cannot tell are treated as if the learner had acted.
  if (navigator.userActivation?.hasBeenActive === false) return;
  void tick().then(() => {
    if (node.isConnected && isLost()) node.focus({ preventScroll: true });
  });
}
