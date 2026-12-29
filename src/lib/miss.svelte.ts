/**
 * Marks the button of a wrong answer, and shakes it unless the learner prefers less motion.
 * The mark stays until the next answer. The button wears the global class `missed`.
 */
export class Miss {
  #key = $state<string | null>(null);

  is(key: string): boolean {
    return this.#key === key;
  }

  /** Call with each answer, right or wrong. */
  note(hit: boolean, key: string, button: HTMLElement): void {
    this.#key = hit ? null : key;
    if (hit || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    button.animate(
      [
        { translate: '0 0' },
        { translate: '5px 0', offset: 0.25 },
        { translate: '-5px 0', offset: 0.55 },
        { translate: '2px 0', offset: 0.8 },
        { translate: '0 0' },
      ],
      { duration: 240, easing: 'ease-out' },
    );
  }
}
