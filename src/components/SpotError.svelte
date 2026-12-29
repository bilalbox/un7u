<script lang="ts">
  /**
   * Minimal stateless view over an `AuditAttempt` (Spot Error hairline-ruled ledger).
   * All mutation rules, soft-bounce tracking, and strict Mastery outcomes live in
   * `src/lib/passage-drill.ts`.
   */
  import { term } from '../lib/display.svelte';
  import { Miss } from '../lib/miss.svelte';
  import type { AuditAttempt, AuditField } from '../lib/passage-drill';
  import SpotDock from './SpotDock.svelte';

  let {
    attempt,
    onupdate,
    onnext,
  }: {
    attempt: AuditAttempt;
    onupdate: (next: AuditAttempt, hit: boolean) => void;
    onnext: () => void;
  } = $props();

  const miss = new Miss();

  function tapChip(wordIndex: number, field: AuditField, button: HTMLElement) {
    const res = attempt.tapChip(wordIndex, field);
    miss.note(res.hit, `${wordIndex}-${field}`, button);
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
              <button
                type="button"
                class={[
                  'chip',
                  chip.statusTone,
                  chip.hit && 'hit',
                  chip.dim && 'dim',
                  miss.is(`${row.wordIndex}-${chip.field}`) && 'missed',
                ]}
                onclick={(e) => tapChip(row.wordIndex, chip.field, e.currentTarget)}
                disabled={attempt.resolved}
              >
                {#if chip.hit && chip.fixLabel}
                  <span class="strike">{term(chip.label)}</span>
                  <span class="fix">{term(chip.fixLabel)}</span>
                {:else}
                  {term(chip.label)}
                {/if}
              </button>
            {/each}
          </div>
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
</style>
