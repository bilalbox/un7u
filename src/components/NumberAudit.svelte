<script lang="ts">
  /**
   * Minimal stateless view over a `NumberAuditAttempt` (Number Spot-the-Error ledger).
   */
  import { shownLocale, term } from '../lib/display.svelte';
  import { Miss } from '../lib/miss.svelte';
  import type { NumberAuditAttempt } from '../lib/number-attempt';
  import { numberPrompt } from '../ui';
  import Mixed from './Mixed.svelte';
  import SpotDock from './SpotDock.svelte';

  let {
    attempt,
    onupdate,
    onnext,
  }: {
    attempt: NumberAuditAttempt;
    onupdate: (next: NumberAuditAttempt, hit: boolean) => void;
    /** Left out inside a quiz, whose result panel goes on to the next question. */
    onnext?: () => void;
  } = $props();

  const miss = new Miss();
  const dir = $derived<'rtl' | 'ltr'>(shownLocale() === 'ar' ? 'rtl' : 'ltr');

  function tap(i: number, button: HTMLElement) {
    const res = attempt.tapToken(i);
    miss.note(res.hit, `${i}`, button);
    onupdate(res.next, res.hit);
  }

  function allRight(): boolean {
    const res = attempt.tapAllRight();
    onupdate(res.next, res.hit);
    return res.hit;
  }
</script>

<div class="audit" lang="ar" dir="rtl">
  <div class="top">
    <p class="prompt" {dir}><Mixed text={numberPrompt(attempt.spec)} {dir} /></p>

    <ul class="ledger">
      {#if attempt.composed.prefix}
        <li class="row static">
          <span class="word prefix">{attempt.composed.prefix}</span>
        </li>
      {/if}
      {#each attempt.tokens as tok, i (`${tok.id}-${i}`)}
        <li class={['row', tok.hit && 'row-hit']}>
          <button
            type="button"
            class={[
              'tok-btn',
              tok.hit && 'hit',
              tok.dim && 'dim',
              miss.is(`${i}`) && 'missed',
            ]}
            onclick={(e) => tap(i, e.currentTarget)}
            disabled={attempt.resolved}
          >
            {#if tok.hit}
              <span class="strike">{tok.shown}</span>
              <span class="fix">{tok.right}</span>
            {:else}
              <span class="word">{tok.shown}</span>
            {/if}
          </button>
          {#if tok.hit}
            <p class="irab">{term(tok.irab)}</p>
          {/if}
        </li>
      {/each}
    </ul>
  </div>

  <SpotDock round={attempt} onallright={allRight} {onnext} />
</div>

<style>
  .audit {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1.25rem;
    padding-top: 1.5vh;
  }
  .top { display: grid; gap: 0.9rem; }
  .prompt {
    font: 700 1.25rem/1.35 var(--sans);
    text-align: center;
    color: var(--muted);
    max-width: none;
  }
  .ledger { border-bottom: 1px solid var(--line); }
  .row { border-top: 1px solid var(--line); padding-block: 0.35rem; }
  .row.static { text-align: center; padding-block: 0.5rem; }
  .row-hit {
    background: color-mix(in srgb, var(--right-tint) 60%, transparent);
    border-radius: 0.75rem;
    padding-inline: 0.5rem;
    margin-inline: -0.5rem;
  }
  .tok-btn {
    display: grid;
    place-items: center;
    inline-size: 100%;
    min-block-size: 3.45rem;
    padding: 0.25rem 0.65rem;
    border-radius: 0.65rem;
    text-align: center;
    transition: scale 90ms ease-out, opacity 140ms ease-out, background-color 120ms ease-out;
  }
  .tok-btn:active:not(:disabled) { scale: 0.97; background: var(--tint); }
  .tok-btn.dim { opacity: 0.48; }
  .word { font: 700 1.75rem/1.45 var(--naskh); }
  .prefix { color: var(--muted); font-weight: 400; }
  .strike { font: 400 1.25rem/1.2 var(--naskh); color: var(--wrong); text-decoration: line-through; }
  .fix { font: 700 1.85rem/1.4 var(--naskh); color: var(--right); }
  .irab { text-align: center; font-size: var(--text-small); color: var(--ink); padding: 0.25rem 0.5rem 0.4rem; max-width: none; }
</style>
