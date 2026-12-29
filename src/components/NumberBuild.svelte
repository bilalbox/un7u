<script lang="ts">
  /**
   * Minimal stateless view over a `NumberBuildAttempt` (Tap Build minimal-contrast assembler).
   */
  import { shownLocale, term } from '../lib/display.svelte';
  import type { NumberBuildAttempt, NumberSpec } from '../lib/numbers';
  import { digits, ui } from '../ui';
  import Mixed from './Mixed.svelte';

  let {
    attempt,
    onpick,
    oninspect,
    onnext,
  }: {
    attempt: NumberBuildAttempt;
    onpick: (next: NumberBuildAttempt, hit: boolean) => void;
    oninspect: (next: NumberBuildAttempt) => void;
    onnext: () => void;
  } = $props();

  let shakeKey = $state<string | null>(null);
  let shakeSeq = $state(0);

  const locale = $derived(shownLocale());
  const dir = $derived<'rtl' | 'ltr'>(locale === 'ar' ? 'rtl' : 'ltr');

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

  function pick(val: string) {
    const res = attempt.pick(val);
    if (!res.hit) {
      shakeSeq++;
      shakeKey = `${val}:${shakeSeq}`;
    }
    onpick(res.next, res.hit);
  }

  function isShaking(val: string): boolean {
    return shakeKey !== null && shakeKey.startsWith(`${val}:`);
  }
</script>

<div class="build" lang="ar" dir="rtl">
  <section class="stage">
    <p class="prompt" {dir}><Mixed text={formatPrompt(attempt.spec)} {dir} /></p>
    {#if attempt.finished}
      <p class="rule" {dir}><Mixed text={ui.numbers.rules[attempt.composed.ruleKey]} {dir} /></p>
    {/if}

    <div class="phrase">
      {#if attempt.composed.prefix}<span class="prefix">{attempt.composed.prefix}</span>{/if}
      {#each attempt.composed.tokens as tok, i (tok.id)}
        {#if attempt.finished}
          <button
            type="button"
            class={['tok filled', tok.built ? 'mabni' : tok.state, attempt.inspectIndex === i && 'inspected']}
            aria-pressed={attempt.inspectIndex === i}
            onclick={() => oninspect(attempt.inspect(i))}
          >
            {tok.text}
          </button>
        {:else if i < attempt.slotPos}
          <span class={['tok filled', tok.built ? 'mabni' : tok.state]}>{tok.text}</span>
        {:else if i === attempt.slotPos}
          <span class="tok cursor">……</span>
        {:else}
          <span class="tok empty">……</span>
        {/if}
      {/each}
    </div>

    {#if attempt.finished}
      <div class="done-note" aria-live="polite">
        <p class={[attempt.missed ? 'muted' : 'ok']} {dir}>
          <Mixed text={attempt.missed ? ui.numbers.doneInspect : ui.numbers.cleanInspect} {dir} />
        </p>
        {#if attempt.inspectIndex >= 0 && attempt.composed.tokens[attempt.inspectIndex]}
          <p class="irab">{term(attempt.composed.tokens[attempt.inspectIndex]!.irab)}</p>
        {/if}
      </div>
    {/if}
  </section>

  <div class="dock">
    {#if attempt.finished}
      <button type="button" class="button next-btn" {dir} onclick={onnext}>{ui.numbers.next}</button>
    {:else}
      <div class="choices">
        {#each attempt.choices as opt (opt)}
          {#key isShaking(opt) ? shakeSeq : 0}
            <button
              type="button"
              class={['key', isShaking(opt) && 'shake']}
              onclick={() => pick(opt)}
            >
              {opt}
            </button>
          {/key}
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .build {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1.5rem;
    padding-top: 2vh;
  }
  .stage { display: grid; gap: 0.75rem; justify-items: center; }
  .prompt {
    font: 700 1.4rem/1.4 var(--sans);
    text-align: center;
    font-variant-numeric: tabular-nums;
    max-width: none;
  }
  .rule {
    font-size: var(--text-small);
    color: var(--muted);
    text-align: center;
    max-width: none;
  }
  .phrase {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: center;
    gap: 0.45rem 0.5rem;
    min-block-size: 5rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    inline-size: 100%;
  }
  .prefix { font: 400 clamp(1.6rem, 7vw, 2.1rem)/1.6 var(--naskh); color: var(--muted); }
  .tok {
    font: 700 clamp(1.6rem, 7vw, 2.1rem)/1.55 var(--naskh);
    padding: 0.1rem 0.4rem;
    border-radius: 0.5rem 0.5rem 0 0;
    border-bottom: 2.5px solid transparent;
  }
  .tok.empty { color: color-mix(in srgb, var(--muted) 45%, transparent); font-weight: 400; }
  .tok.cursor { color: var(--ink); border-bottom-color: var(--ink); }
  .tok.raf { color: var(--raf); }
  .tok.nasb { color: var(--nasb); }
  .tok.khafd { color: var(--khafd); }
  .tok.mabni { color: var(--ink); }
  .tok.inspected { background: var(--tint); }

  .done-note {
    display: grid;
    gap: 0.4rem;
    justify-items: center;
    text-align: center;
    padding-top: 0.5rem;
    border-top: 1px solid var(--line);
    inline-size: 100%;
  }
  .done-note .ok { color: var(--right); font-weight: 600; font-size: var(--text-small); }
  .done-note .muted { color: var(--muted); font-size: var(--text-small); }
  .irab { font-size: var(--text-small); color: var(--ink); max-width: 28rem; line-height: 1.65; }

  .choices { display: grid; gap: 0.55rem; }
  .key {
    min-block-size: 3.75rem;
    padding: 0.45rem 1rem;
    border-radius: 0.85rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1px var(--line);
    font: 700 1.65rem/1.45 var(--naskh);
    text-align: center;
    transition: scale 90ms ease-out, background-color 120ms ease-out;
  }
  .key:active { scale: 0.97; background: var(--tint); }
  .next-btn { min-block-size: 3.45rem; }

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
