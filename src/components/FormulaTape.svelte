<script lang="ts">
  /**
   * Minimal stateless view over a `TapeAttempt` (Formula Tape rapid-fire full i'rab).
   * All state transitions, overlap-free chip selection, and Mastery outcomes live in
   * `src/lib/passage-drill.ts`.
   */
  import { shownLocale, term } from '../lib/display.svelte';
  import { wordBreakdown } from '../lib/glossary';
  import { Miss } from '../lib/miss.svelte';
  import type { TapeAttempt } from '../lib/passage-drill';
  import { digits, ui } from '../ui';
  import Mixed from './Mixed.svelte';

  let {
    attempt,
    onpick,
    oninspect,
    onnext,
  }: {
    attempt: TapeAttempt;
    onpick: (next: TapeAttempt, hit: boolean) => void;
    oninspect: (next: TapeAttempt) => void;
    onnext: () => void;
  } = $props();

  const miss = new Miss();

  function pick(value: string, button: HTMLElement) {
    const res = attempt.pick(value);
    miss.note(res.hit, value, button);
    onpick(res.next, res.hit);
  }

  const breakdown = $derived(
    attempt.inspectWord ? wordBreakdown(attempt.inspectWord.raw, shownLocale()) : null,
  );
  const slotMarkLabel = $derived(attempt.formula.status === 'mabni' ? ui.wordBuiltOn : ui.wordMarker);
  const dir = $derived<'rtl' | 'ltr'>(shownLocale() === 'ar' ? 'rtl' : 'ltr');
</script>

<!-- What is to be filled in, named as in the breakdown that follows. -->
{#snippet label(text: string)}<bdi lang={shownLocale()}>{text}</bdi>{/snippet}

<div class="flow" lang="ar" dir="rtl">
  <section class="stage">
    <div class="sentence">
      {#each attempt.words as w (w.index)}
        {#if attempt.finished}
          <button
            type="button"
            class={['w', w.doneStatus, !w.asked && 'plain', w.inspected && 'inspected']}
            aria-pressed={w.inspected}
            onclick={() => oninspect(attempt.inspect(w.index))}
          >
            <span>{w.text}</span>
            {#if w.asked}
              <span class={['pip', 'done', w.missed && 'dirty']}></span>
            {/if}
          </button>
        {:else}
          <span class={['w', w.doneStatus, w.active && 'at', !w.asked && 'plain']}>
            <span>{w.text}</span>
            {#if w.asked}
              <span class={['pip', w.doneStatus && 'done', w.doneStatus && w.missed && 'dirty']}></span>
            {/if}
          </span>
        {/if}
      {/each}
    </div>

    {#if !attempt.finished && attempt.activeWord}
      <div class="formula" aria-live="polite">
        <span class={['token', attempt.formula.role ? 'set' : attempt.slot === 'role' && 'cursor']}>
          {#if attempt.formula.role}{term(attempt.formula.role)}{:else}{@render label(ui.wordRole)}{/if}
        </span>
        <span
          class={[
            'token',
            attempt.formula.status ? `set ${attempt.formula.status}` : attempt.slot === 'status' && 'cursor',
          ]}
        >
          {#if attempt.formula.status}
            {attempt.formula.status === 'mabni'
              ? ui.passageDrill.built
              : term(ui.passageDrill.statusLabels[attempt.formula.status])}
          {:else}
            {@render label(ui.wordCase)}
          {/if}
        </span>
        <span class={['token', attempt.slot === 'mark' && 'cursor']}>
          {@render label(slotMarkLabel)}
        </span>
      </div>
    {:else if attempt.finished}
      <div class="done-bar" aria-live="polite">
        <p class="done-line" lang={shownLocale()} {dir}>
          {#if attempt.cleanCount === attempt.totalCount}
            <span class="ok">{ui.passageDrill.clean}</span>
          {:else}
            <span>{ui.score(digits(attempt.cleanCount), digits(attempt.totalCount))}</span>
          {/if}
          <span class="muted"> · <Mixed text={ui.tapWord} /></span>
        </p>
        {#if attempt.inspectWord}
          {#if breakdown}
            <dl class="breakdown" lang={shownLocale()} {dir}>
              {#if breakdown.role}
                <dt>{ui.wordRole}</dt>
                <dd><bdi lang="ar" dir="rtl">{term(breakdown.role.term)}</bdi>{#if breakdown.role.gloss}{' — '}<Mixed text={breakdown.role.gloss} />{/if}</dd>
              {/if}
              {#if breakdown.status}
                <dt>{ui.wordCase}</dt>
                <dd><bdi lang="ar" dir="rtl">{term(breakdown.status.term)}</bdi>{#if breakdown.status.gloss}{' — '}<Mixed text={breakdown.status.gloss} />{/if}</dd>
              {/if}
              {#if breakdown.marker}
                <dt>{ui.wordMarker}</dt>
                <dd><bdi lang="ar" dir="rtl">{term(breakdown.marker.term)}</bdi>{#if breakdown.marker.gloss}{' — '}<Mixed text={breakdown.marker.gloss} />{/if}</dd>
              {/if}
              {#if breakdown.builtOn}
                <dt>{ui.wordBuiltOn}</dt>
                <dd><bdi lang="ar" dir="rtl">{term(breakdown.builtOn.term)}</bdi>{#if breakdown.builtOn.gloss}{' — '}<Mixed text={breakdown.builtOn.gloss} />{/if}</dd>
              {/if}
            </dl>
          {/if}
          <p class="inspect-irab">{term(attempt.inspectWord.irab)}</p>
        {/if}
      </div>
    {/if}
  </section>

  <div class="dock">
    {#if attempt.finished}
      <button type="button" class="button next-btn" onclick={onnext}>{ui.next}</button>
    {:else if attempt.slot === 'status'}
      <div class="kb-status">
        {#each attempt.options as opt (opt.value)}
          <button
            type="button"
            class={['key status-key', opt.tone, miss.is(opt.value) && 'missed']}
            onclick={(e) => pick(opt.value, e.currentTarget)}
          >
            {#if opt.sub}<span class="sub" aria-hidden="true">{opt.sub}</span>{/if}
            <span>{term(opt.label)}</span>
          </button>
        {/each}
      </div>
    {:else}
      <div class="kb-grid">
        {#each attempt.options as opt (opt.value)}
          <button
            type="button"
            class={['key', attempt.slot === 'mark' && 'mark-key', miss.is(opt.value) && 'missed']}
            onclick={(e) => pick(opt.value, e.currentTarget)}
          >
            {#if opt.sub}<span class="sub" aria-hidden="true">{opt.sub}</span>{/if}
            <span>{term(opt.label)}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .flow {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1.5rem;
    padding-top: 2.5vh;
  }
  .stage {
    display: grid;
    gap: 1.5rem;
    justify-items: center;
  }
  .sentence {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem 0.75rem;
  }
  .w {
    display: grid;
    justify-items: center;
    padding: 0.1rem 0.25rem;
    border-radius: 0.5rem;
    font: 400 clamp(1.9rem, 8.5vw, 2.5rem)/1.65 var(--naskh);
    color: var(--muted);
    transition: color 160ms ease-out, scale 140ms ease-out, background-color 140ms ease-out;
  }
  .w.plain { opacity: 0.45; }
  .w.at { color: var(--ink); font-weight: 700; scale: 1.07; }
  .w.inspected { background: var(--tint); }
  .w.raf { color: var(--raf); }
  .w.nasb { color: var(--nasb); }
  .w.khafd { color: var(--khafd); }
  .w.jazm { color: var(--jazm); }
  .w.mabni { color: var(--ink); }

  .pip {
    inline-size: 0.35rem;
    block-size: 0.35rem;
    border-radius: 50%;
    background: var(--line);
    transition: inline-size 160ms ease-out, background-color 160ms ease-out;
  }
  .w.at .pip {
    inline-size: 1.2rem;
    background: var(--ink);
    border-radius: 999px;
  }
  .pip.done { background: var(--right); }
  .pip.done.dirty { background: var(--wrong); }

  .formula {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem 1rem;
    padding-block: 0.75rem;
    border-top: 1px solid var(--line);
    min-inline-size: min(100%, 20rem);
  }
  .token {
    padding-block: 0.15rem 0.25rem;
    padding-inline: 0.35rem;
    font-size: var(--text-lead);
    color: color-mix(in srgb, var(--muted) 65%, transparent);
    border-bottom: 2px solid transparent;
    transition: color 140ms ease-out, border-color 140ms ease-out;
  }
  .token.cursor {
    color: var(--ink);
    font-weight: 600;
    border-bottom-color: var(--ink);
  }
  .token.set {
    color: var(--ink);
    font-weight: 600;
  }
  .token.set.raf { color: var(--raf); }
  .token.set.nasb { color: var(--nasb); }
  .token.set.khafd { color: var(--khafd); }
  .token.set.jazm { color: var(--jazm); }

  .done-bar {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    text-align: center;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    inline-size: 100%;
  }
  .done-line {
    font-size: var(--text-small);
    max-width: none;
  }
  .done-line .ok {
    color: var(--right);
    font-weight: 600;
  }
  .done-line .muted {
    color: var(--muted);
  }
  .breakdown {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.15rem 0.85rem;
    margin: 0.25rem 0;
    font: 400 var(--text-small)/1.5 var(--sans);
    text-align: start;
  }
  .breakdown dt { color: var(--muted); }
  .breakdown dd { margin: 0; }
  .breakdown bdi { font: 700 var(--naskh-term)/1.4 var(--naskh); }
  .inspect-irab {
    font-size: var(--text-small);
    color: var(--ink);
    line-height: 1.7;
    max-width: 28rem;
  }

  .dock {
    padding-top: 0.5rem;
  }
  .kb-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
  }
  .kb-status {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.4rem;
  }
  .key {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-block-size: 3.45rem;
    padding: 0.35rem 0.65rem;
    border-radius: 0.85rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1px var(--line);
    font-size: var(--text-body);
    font-weight: 600;
    text-align: center;
    transition: scale 90ms ease-out, background-color 120ms ease-out, box-shadow 120ms ease-out;
  }
  .key:active {
    scale: 0.96;
    background: var(--tint);
  }
  .status-key {
    flex-direction: column;
    gap: 0.1rem;
    min-block-size: 4.5rem;
    padding-inline: 0.15rem;
    font-size: 0.88rem;
  }
  .mark-key .sub {
    color: var(--muted);
    font: 700 1.4rem/1.2 var(--naskh);
  }
  .status-key .sub {
    font: 700 1.55rem/1.25 var(--naskh);
  }
  .key.raf { color: var(--raf); }
  .key.nasb { color: var(--nasb); }
  .key.khafd { color: var(--khafd); }
  .key.jazm { color: var(--jazm); }
  .key.mabni { color: var(--ink); background: var(--tint); }

  .next-btn {
    min-block-size: 3.45rem;
  }
</style>
