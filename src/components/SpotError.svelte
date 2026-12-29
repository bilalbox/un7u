<script lang="ts">
  /**
   * Minimal stateless view over an `AuditAttempt` (Spot Error hairline-ruled ledger).
   * All mutation rules, soft-bounce tracking, and strict Mastery outcomes live in
   * `src/lib/passage-drill.ts`.
   */
  import { term } from '../lib/display.svelte';
  import type { AuditAttempt, AuditField } from '../lib/passage-drill';
  import { dirOf } from '../lib/text';
  import { ui } from '../ui';

  let {
    attempt,
    onupdate,
    onnext,
  }: {
    attempt: AuditAttempt;
    onupdate: (next: AuditAttempt, hit: boolean) => void;
    onnext: () => void;
  } = $props();

  let shakeKey = $state<string | null>(null);
  let shakeSeq = $state(0);
  let autoTimer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => () => {
    if (autoTimer) clearTimeout(autoTimer);
  });

  function bounce(key: string) {
    shakeSeq++;
    shakeKey = `${key}:${shakeSeq}`;
  }

  function tapChip(wordIndex: number, field: AuditField) {
    const res = attempt.tapChip(wordIndex, field);
    if (!res.hit) bounce(`${wordIndex}-${field}`);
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
    if (!res.hit) bounce('all-right');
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
    <p class="sentence">
      {#each attempt.words as w (w.index)}
        <span class={[!w.asked && 'plain']}>{w.text}</span>{' '}
      {/each}
    </p>

    <ul class="ledger">
      {#each attempt.rows as row (row.wordIndex)}
        <li class={['row', row.hit && 'row-hit']}>
          <span class="w">{row.text}</span>
          <div class="chips">
            {#each row.chips as chip (chip.field)}
              {#key isShaking(`${row.wordIndex}-${chip.field}`) ? shakeSeq : 0}
                <button
                  type="button"
                  class={[
                    'chip',
                    chip.statusTone,
                    chip.hit && 'hit',
                    chip.dim && 'dim',
                    isShaking(`${row.wordIndex}-${chip.field}`) && 'shake',
                  ]}
                  onclick={() => tapChip(row.wordIndex, chip.field)}
                  disabled={attempt.resolved}
                >
                  {#if chip.hit && chip.fixLabel}
                    <span class="strike">{term(chip.label)}</span>
                    <span class="fix">{term(chip.fixLabel)}</span>
                  {:else}
                    {term(chip.label)}
                  {/if}
                </button>
              {/key}
            {/each}
          </div>
        </li>
      {/each}
    </ul>
  </div>

  <div class="dock">
    {#key isShaking('all-right') ? shakeSeq : 0}
      <button
        type="button"
        dir={dirOf(ui.passageDrill.allCorrect)}
        class={[
          'button action',
          attempt.resolved && attempt.errorCount === 0 && 'all-ok-hit',
          !attempt.resolved && 'quiet',
          isShaking('all-right') && 'shake',
        ]}
        onclick={tapAllRight}
      >
        {#if attempt.resolved}
          {attempt.errorCount === 0 ? ui.passageDrill.correct : ui.passageDrill.next}
        {:else if attempt.wrongAllRight}
          {ui.passageDrill.wrongAllRight}
        {:else}
          {ui.passageDrill.allCorrect}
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
  .top {
    display: grid;
    gap: 1.25rem;
  }
  .sentence {
    font: 400 clamp(1.8rem, 8vw, 2.3rem)/1.65 var(--naskh);
    text-align: center;
    max-width: none;
  }
  .plain { color: var(--muted); opacity: 0.45; }

  .ledger {
    border-bottom: 1px solid var(--line);
  }
  .row {
    display: grid;
    gap: 0.3rem;
    padding-block: 0.7rem;
    border-top: 1px solid var(--line);
    transition: background-color 140ms ease-out;
  }
  .row-hit {
    padding-inline: 0.5rem;
    margin-inline: -0.5rem;
    border-radius: 0.75rem;
    background: color-mix(in srgb, var(--right-tint) 60%, transparent);
  }
  .w {
    font: 700 var(--naskh-item)/1.35 var(--naskh);
  }
  .chips {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.4rem;
  }
  .chip {
    display: grid;
    place-items: center;
    min-block-size: 2.9rem;
    padding: 0.25rem 0.35rem;
    border-radius: 0.65rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1px var(--line);
    font-size: 0.85rem;
    font-weight: 600;
    line-height: 1.25;
    text-align: center;
    transition: scale 90ms ease-out, opacity 140ms ease-out, background-color 120ms ease-out;
  }
  .chip:active:not(:disabled) {
    scale: 0.96;
    background: var(--tint);
  }
  .chip.dim {
    opacity: 0.5;
  }
  .chip.raf { color: var(--raf); }
  .chip.nasb { color: var(--nasb); }
  .chip.khafd { color: var(--khafd); }
  .chip.jazm { color: var(--jazm); }
  .chip.mabni { color: var(--ink); background: var(--tint); }

  .chip.hit {
    background: var(--right-tint);
    box-shadow: inset 0 0 0 1.5px var(--right);
    color: var(--right);
    opacity: 1;
  }
  .strike {
    font-size: 0.72rem;
    color: var(--wrong);
    text-decoration: line-through;
    line-height: 1.1;
  }
  .fix {
    color: var(--right);
    font-weight: 600;
  }

  .action {
    min-block-size: 3.45rem;
  }
  .all-ok-hit {
    background: var(--right) !important;
    color: var(--on-ink) !important;
    box-shadow: none !important;
  }
  .shake {
    background: var(--wrong-tint) !important;
    box-shadow: inset 0 0 0 1.5px var(--wrong) !important;
    color: var(--wrong) !important;
  }
  @media (prefers-reduced-motion: no-preference) {
    .shake {
      animation: bounce-wrong 240ms ease-out;
    }
  }
  @keyframes bounce-wrong {
    0%, 100% { translate: 0 0; }
    25% { translate: 5px 0; }
    55% { translate: -5px 0; }
    80% { translate: 2px 0; }
  }
</style>
