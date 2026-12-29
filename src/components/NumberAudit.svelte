<script lang="ts">
  /**
   * Minimal stateless view over a `NumberAuditAttempt` (Number Spot-the-Error ledger).
   */
  import { shownLocale, term } from '../lib/display.svelte';
  import type { NumberAuditAttempt, NumberSpec } from '../lib/numbers';
  import { digits, ui } from '../ui';
  import Mixed from './Mixed.svelte';

  let {
    attempt,
    onupdate,
    onnext,
  }: {
    attempt: NumberAuditAttempt;
    onupdate: (next: NumberAuditAttempt, hit: boolean) => void;
    onnext: () => void;
  } = $props();

  let shakeKey = $state<string | null>(null);
  let shakeSeq = $state(0);
  let autoTimer: ReturnType<typeof setTimeout> | null = null;

  const locale = $derived(shownLocale());
  const dir = $derived<'rtl' | 'ltr'>(locale === 'ar' ? 'rtl' : 'ltr');

  $effect(() => () => {
    if (autoTimer) clearTimeout(autoTimer);
  });

  function formatPrompt(spec: NumberSpec): string {
    const n = digits(spec.value);
    if (spec.mode === 'year-sana') return ui.numbers.promptYearSana(n);
    if (spec.mode === 'year-aam') return ui.numbers.promptYearAam(n);
    const nounText =
      locale === 'ar'
        ? spec.mode === 'ordinal'
          ? spec.noun.label
          : spec.value === 1
            ? spec.noun.label
            : spec.noun.plural.raf
        : spec.value === 1 || spec.mode === 'ordinal'
          ? spec.noun.gloss[locale]
          : spec.noun.pluralGloss[locale];
    if (spec.mode === 'ordinal') return ui.numbers.promptOrdinal(n, nounText);
    return ui.numbers.promptCardinal(n, nounText, spec.order);
  }

  function bounce(key: string) {
    shakeSeq++;
    shakeKey = `${key}:${shakeSeq}`;
  }

  function tap(i: number) {
    const res = attempt.tapToken(i);
    if (!res.hit) bounce(`tok-${i}`);
    onupdate(res.next, res.hit);
  }

  function tapAllRight() {
    if (attempt.resolved) {
      if (autoTimer) {
        clearTimeout(autoTimer);
        autoTimer = null;
      }
      onnext();
      return;
    }
    const res = attempt.tapAllRight();
    if (!res.hit) bounce('all-ok');
    onupdate(res.next, res.hit);
    if (res.autoAdvance) {
      autoTimer = setTimeout(() => {
        autoTimer = null;
        onnext();
      }, 480);
    }
  }

  function isShaking(key: string): boolean {
    return shakeKey !== null && shakeKey.startsWith(`${key}:`);
  }
</script>

<div class="audit" lang="ar" dir="rtl">
  <div class="top">
    <p class="prompt" {dir}><Mixed text={formatPrompt(attempt.spec)} {dir} /></p>

    <ul class="ledger">
      {#if attempt.composed.prefix}
        <li class="row static">
          <span class="word prefix">{attempt.composed.prefix}</span>
        </li>
      {/if}
      {#each attempt.tokens as tok, i (`${tok.id}-${i}`)}
        <li class={['row', tok.hit && 'row-hit']}>
          {#key isShaking(`tok-${i}`) ? shakeSeq : 0}
            <button
              type="button"
              class={[
                'tok-btn',
                tok.hit && 'hit',
                tok.dim && 'dim',
                isShaking(`tok-${i}`) && 'shake',
              ]}
              onclick={() => tap(i)}
              disabled={attempt.resolved}
            >
              {#if tok.hit}
                <span class="strike">{tok.shown}</span>
                <span class="fix">{tok.right}</span>
              {:else}
                <span class="word">{tok.shown}</span>
              {/if}
            </button>
          {/key}
          {#if tok.hit}
            <p class="irab">{term(tok.irab)}</p>
          {/if}
        </li>
      {/each}
    </ul>
  </div>

  <div class="dock">
    {#key isShaking('all-ok') ? shakeSeq : 0}
      <button
        type="button"
        {dir}
        class={[
          'button action',
          attempt.resolved && attempt.errorCount === 0 && 'all-ok-hit',
          !attempt.resolved && 'quiet',
          isShaking('all-ok') && 'shake',
        ]}
        onclick={tapAllRight}
      >
        {#if attempt.resolved}
          {attempt.errorCount === 0 ? ui.numbers.correct : ui.numbers.next}
        {:else if attempt.wrongAllRight}
          {ui.numbers.wrongAllRight}
        {:else}
          {ui.numbers.allCorrect}
        {/if}
      </button>
    {/key}
  </div>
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
  .action { min-block-size: 3.45rem; }
  .all-ok-hit { background: var(--right) !important; color: var(--on-ink) !important; box-shadow: none !important; }
  .shake {
    background: var(--wrong-tint) !important;
    box-shadow: inset 0 0 0 1.5px var(--wrong) !important;
    color: var(--wrong) !important;
  }
  @media (prefers-reduced-motion: no-preference) {
    .shake { animation: bounce-wrong 240ms ease-out; }
  }
  @keyframes bounce-wrong {
    0%, 100% { translate: 0 0; }
    25% { translate: 5px 0; }
    55% { translate: -5px 0; }
    80% { translate: 2px 0; }
  }
</style>
