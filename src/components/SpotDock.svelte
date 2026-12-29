<script lang="ts">
  /**
   * The button under a Spot Error round: "all correct", and then on to the next.
   * A round without an error goes on by itself once that is seen.
   */
  import { Miss } from '../lib/miss.svelte';
  import type { Hunt } from '../lib/spot-error';
  import { dirOf } from '../lib/text';
  import { ui } from '../ui';

  let {
    round,
    onallright,
    onnext,
  }: {
    round: Pick<Hunt, 'hasError' | 'resolved' | 'wrongAllRight'>;
    /** Answers "all correct", and returns whether it was right. */
    onallright: () => boolean;
    /** Left out inside a quiz, whose result panel goes on to the next question. */
    onnext?: () => void;
  } = $props();

  const miss = new Miss();
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(timer));

  const label = $derived(
    round.resolved
      ? round.hasError ? ui.next : ui.passageDrill.correct
      : round.wrongAllRight ? ui.passageDrill.wrongAllRight : ui.passageDrill.allCorrect,
  );

  function tap(e: MouseEvent & { currentTarget: HTMLButtonElement }) {
    if (round.resolved) {
      clearTimeout(timer);
      onnext?.();
      return;
    }
    const button = e.currentTarget;
    const hit = onallright();
    miss.note(hit, 'all', button);
    if (hit && onnext) timer = setTimeout(onnext, 480);
  }
</script>

<div class="dock">
  {#if onnext || !round.resolved}
    <button
      type="button"
      dir={dirOf(label)}
      class={[
        'button action',
        round.resolved && !round.hasError && 'all-ok-hit',
        !round.resolved && 'quiet',
        !round.resolved && miss.is('all') && 'missed',
      ]}
      onclick={tap}
    >
      {label}
    </button>
  {/if}
</div>

<style>
  .action { min-block-size: 3.45rem; }
  .all-ok-hit {
    background: var(--right);
    color: var(--on-ink);
    box-shadow: none;
  }
</style>
