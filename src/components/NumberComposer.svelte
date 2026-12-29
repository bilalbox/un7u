<script lang="ts">
  /**
   * Interactive Arabic Number Composer (`العدد والمعدود`) embedded inside the `adad` lesson.
   * Thin view over `composeNumber()` from `src/lib/numbers.ts`.
   */
  import { shownLocale, term } from '../lib/display.svelte';
  import {
    NUMBER_NOUNS,
    QUICK_NUMBERS,
    composeNumber,
    numberRange,
    type CaseState,
    type NumberMode,
    type ReadingOrder,
  } from '../lib/numbers';
  import { digits, ui, uiTitle } from '../ui';
  import Mixed from './Mixed.svelte';
  import Title from './Title.svelte';

  let value = $state(1417);
  let nounId = $state('cat');
  let caseState = $state<CaseState>('raf');
  let mode = $state<NumberMode>('cardinal');
  let order = $state<ReadingOrder>('descending');
  let selectedId = $state<string | null>(null);

  const noun = $derived(NUMBER_NOUNS.find((n) => n.id === nounId) ?? NUMBER_NOUNS[0]!);
  const range = $derived(numberRange(mode));
  /** The number worded: the one entered, unless this mode cannot word it. */
  const shown = $derived(Math.max(range.min, Math.min(range.max, value)));
  const composed = $derived(composeNumber({ value: shown, noun, state: caseState, mode, order }));
  const activeToken = $derived(
    selectedId ? composed.tokens.find((t) => t.id === selectedId) ?? null : null,
  );
  const canFlipOrder = $derived(mode !== 'ordinal' && value >= 100);
  const isYear = $derived(mode === 'year-sana' || mode === 'year-aam');
  const dir = $derived<'rtl' | 'ltr'>(shownLocale() === 'ar' ? 'rtl' : 'ltr');

  function setValue(n: number) {
    value = n;
    selectedId = null;
  }

  function onInput(e: Event & { currentTarget: HTMLInputElement }) {
    const digitsOnly = e.currentTarget.value.replace(/[^\d]/g, '');
    // An emptied field waits for the next number.
    if (!digitsOnly) return;
    const n = Number(digitsOnly);
    setValue(Math.min(range.max, n));
    if (n > range.max) e.currentTarget.value = String(shown);
  }
</script>

<div class="composer">
  <h2><Title title={uiTitle((s) => s.numbers.composerTitle)} /></h2>
  <p class="rule-tag" {dir}><Mixed text={ui.numbers.rules[composed.ruleKey]} {dir} /></p>

  <div class="phrase" lang="ar" dir="rtl" role="group" aria-label={composed.fullText}>
    {#if composed.prefix}
      <span class="prefix">{composed.prefix}</span>
    {/if}
    {#each composed.tokens as tok (tok.id)}
      <button
        type="button"
        class={[
          'tok',
          tok.built ? 'mabni' : tok.state,
          tok.governsNoun && 'gov',
          selectedId === tok.id && 'selected',
        ]}
        onclick={() => (selectedId = selectedId === tok.id ? null : tok.id)}
      >
        <span class="word">{tok.text}</span>
        <span class="tag">
          <bdi {dir}>{term(ui.numbers.polarities[tok.built ? 'built' : tok.polarity])}</bdi>{tok.governsNoun ? ' ←' : ''}
        </span>
      </button>
    {/each}
  </div>

  <div class="irab-panel" aria-live="polite">
    {#if activeToken}
      <strong lang="ar" dir="rtl">{activeToken.text}</strong>
      <p lang="ar" dir="rtl">{term(activeToken.irab)}</p>
    {:else}
      <p class="hint" {dir}><Mixed text={ui.numbers.composerHint} {dir} /></p>
    {/if}
  </div>

  <div class="controls" dir="rtl">
    <div class="row-input">
      <label for="num-composer-input" class="visually-hidden">{ui.numbers.numberLabel}</label>
      <input
        id="num-composer-input"
        type="number"
        inputmode="numeric"
        min={range.min}
        max={range.max}
        value={shown}
        oninput={onInput}
        onblur={(e) => (e.currentTarget.value = String(shown))}
        aria-describedby={mode === 'ordinal' ? 'num-composer-range' : undefined}
        dir="ltr"
      />
      {#if canFlipOrder}
        <button
          type="button"
          class="order-btn"
          onclick={() => (order = order === 'descending' ? 'ascending' : 'descending')}
        >
          {order === 'descending' ? ui.numbers.orderDesc : ui.numbers.orderAsc}
        </button>
      {/if}
    </div>

    {#if mode === 'ordinal'}
      <p class="hint" id="num-composer-range" {dir}><Mixed text={ui.numbers.ordinalRange} {dir} /></p>
    {/if}

    <div class="quick" dir="ltr">
      {#each QUICK_NUMBERS.filter((n) => n >= range.min && n <= range.max) as n (n)}
        <button type="button" class={['chip', shown === n && 'on']} onclick={() => setValue(n)}>
          {digits(n)}
        </button>
      {/each}
    </div>

    <div class="seg" role="radiogroup" aria-label={ui.numbers.composerTitle}>
      <button type="button" role="radio" aria-checked={mode === 'cardinal'} onclick={() => { mode = 'cardinal'; selectedId = null; }}>
        <bdi {dir}><Mixed text={ui.numbers.modes.cardinal} {dir} /></bdi>
      </button>
      <button type="button" role="radio" aria-checked={mode === 'year-sana'} onclick={() => { mode = 'year-sana'; selectedId = null; }}>
        {ui.numbers.modes.yearSana}
      </button>
      <button type="button" role="radio" aria-checked={mode === 'year-aam'} onclick={() => { mode = 'year-aam'; selectedId = null; }}>
        {ui.numbers.modes.yearAam}
      </button>
      <button type="button" role="radio" aria-checked={mode === 'ordinal'} onclick={() => { mode = 'ordinal'; selectedId = null; }}>
        <bdi {dir}><Mixed text={ui.numbers.modes.ordinal} {dir} /></bdi>
      </button>
    </div>

    {#if !isYear}
      <div class="seg three" role="radiogroup" aria-label={ui.wordCase}>
        <button type="button" role="radio" class="c-raf" aria-checked={caseState === 'raf'} onclick={() => { caseState = 'raf'; selectedId = null; }}>
          {term(ui.numbers.cases.raf)}
        </button>
        <button type="button" role="radio" class="c-nasb" aria-checked={caseState === 'nasb'} onclick={() => { caseState = 'nasb'; selectedId = null; }}>
          {term(ui.numbers.cases.nasb)}
        </button>
        <button type="button" role="radio" class="c-khafd" aria-checked={caseState === 'khafd'} onclick={() => { caseState = 'khafd'; selectedId = null; }}>
          {term(ui.numbers.cases.khafd)}
        </button>
      </div>

      <div class="nouns">
        {#each NUMBER_NOUNS as n (n.id)}
          <button
            type="button"
            class={['noun-chip', nounId === n.id && 'on']}
            onclick={() => { nounId = n.id; selectedId = null; }}
          >
            <span lang="ar" dir="rtl">{n.label}</span>
            <span class="g" {dir}>{ui.numbers.genders[n.gender]}{n.trap ? ' !' : ''}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .composer {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    min-inline-size: 0;
  }
  h2 {
    font-size: var(--text-title);
    font-weight: 600;
  }
  .rule-tag {
    text-align: center;
    font-size: var(--text-small);
    color: var(--muted);
    max-width: none;
  }
  .phrase {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: center;
    gap: 0.45rem 0.55rem;
    min-block-size: 5.5rem;
    padding-block: 0.35rem;
  }
  .prefix {
    font: 400 clamp(1.65rem, 7vw, 2.15rem)/1.6 var(--naskh);
    color: var(--muted);
    padding-top: 0.2rem;
  }
  .tok {
    display: grid;
    justify-items: center;
    gap: 0.1rem;
    padding: 0.2rem 0.5rem 0.35rem;
    border-radius: 0.55rem 0.55rem 0 0;
    border-bottom: 3px solid transparent;
    text-align: center;
    transition: background-color 140ms ease-out, scale 100ms ease-out;
  }
  .tok:active { scale: 0.96; }
  .tok .word { font: 700 clamp(1.65rem, 7vw, 2.15rem)/1.5 var(--naskh); }
  .tok .tag { font-size: 0.72rem; font-weight: 600; color: var(--muted); }
  .tok.raf { color: var(--raf); border-bottom-color: color-mix(in srgb, var(--raf) 55%, transparent); }
  .tok.nasb { color: var(--nasb); border-bottom-color: color-mix(in srgb, var(--nasb) 55%, transparent); }
  .tok.khafd { color: var(--khafd); border-bottom-color: color-mix(in srgb, var(--khafd) 55%, transparent); }
  .tok.mabni { color: var(--ink); border-bottom-style: dashed; border-bottom-color: var(--control); }
  .tok.gov .tag { color: var(--ink); }
  .tok.selected { background: var(--tint); }

  .irab-panel {
    min-block-size: 4rem;
    padding-top: 0.65rem;
    border-top: 1px solid var(--line);
    display: grid;
    gap: 0.15rem;
    align-content: start;
  }
  .irab-panel strong { font: 700 var(--naskh-item)/1.4 var(--naskh); }
  .irab-panel p { font-size: var(--text-small); line-height: 1.6; max-width: none; }
  .hint { max-width: none; font-size: var(--text-small); color: var(--muted); text-align: center; }
  .irab-panel .hint { color: var(--muted); text-align: center; }

  .controls {
    display: grid;
    gap: 0.65rem;
    min-inline-size: 0;
  }
  .controls > * { min-inline-size: 0; }
  .row-input {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.45rem;
  }
  .row-input:not(:has(.order-btn)) { grid-template-columns: minmax(0, 1fr); }
  input {
    inline-size: 100%;
    min-inline-size: 0;
    min-block-size: 3rem;
    padding: 0.35rem 0.75rem;
    border: 1.5px solid var(--line);
    border-radius: 0.75rem;
    background: var(--raised);
    font: 600 var(--text-lead)/1.2 var(--sans);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .order-btn {
    min-block-size: 3rem;
    padding-inline: 0.75rem;
    border-radius: 0.75rem;
    background: var(--ink);
    color: var(--on-ink);
    font-size: 0.85rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .order-btn:active { scale: 0.96; }

  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    justify-content: center;
  }
  .chip {
    min-inline-size: 2.75rem;
    min-block-size: 2.45rem;
    padding-inline: 0.55rem;
    border-radius: 999px;
    background: var(--raised);
    box-shadow: inset 0 0 0 1px var(--line);
    font-size: 0.85rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .chip.on { background: var(--ink); color: var(--on-ink); box-shadow: none; }

  .seg {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.25rem;
    padding: 0.2rem;
    border-radius: 0.8rem;
    background: var(--tint);
  }
  .seg.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .seg button {
    min-block-size: 2.75rem;
    border-radius: 0.6rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--muted);
    text-align: center;
    padding-inline: 0.2rem;
    white-space: nowrap;
  }
  .seg button[aria-checked='true'] {
    background: var(--raised);
    color: var(--ink);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);
  }
  .seg button.c-raf[aria-checked='true'] { color: var(--raf); }
  .seg button.c-nasb[aria-checked='true'] { color: var(--nasb); }
  .seg button.c-khafd[aria-checked='true'] { color: var(--khafd); }

  .nouns {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.4rem;
  }
  .noun-chip {
    display: grid;
    justify-items: center;
    align-content: center;
    min-block-size: 3.1rem;
    padding: 0.25rem 0.3rem;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1px var(--line);
    text-align: center;
  }
  .noun-chip span:first-child { font: 700 1.2rem/1.3 var(--naskh); }
  .noun-chip .g { font-size: 0.7rem; color: var(--muted); }
  .noun-chip.on { box-shadow: inset 0 0 0 2px var(--ink); background: var(--tint); }
</style>
