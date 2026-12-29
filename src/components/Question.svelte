<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { Explanation } from '../content/types';
  import { progress } from '../lib/progress.svelte';
  import { createAttempt, type ClozeGroup, type Item, type QuestionAttempt } from '../lib/question';
  import { shownLocale, term } from '../lib/display.svelte';
  import { arrive } from '../lib/focus';
  import { dirOf, langOf } from '../lib/text';
  import { resolvePrompt, ui } from '../ui';
  import HowTo from './HowTo.svelte';
  import Icon from './Icon.svelte';
  import Labels from './Labels.svelte';
  import Marked from './Marked.svelte';
  import Mixed from './Mixed.svelte';
  import NumberAudit from './NumberAudit.svelte';
  import NumberBuild from './NumberBuild.svelte';
  import Studied from './Studied.svelte';

  /**
   * Mounted fresh for every question (keyed by the parent). Switching Help Language
   * projects `wording` onto the active QuestionAttempt while keeping shuffle order
   * and everything the learner picked, placed, or typed.
   */
  let { item, wording, onanswer, unsure = false }: {
    item: Item;
    wording?: Explanation;
    onanswer: (attempt: QuestionAttempt) => void;
    /** Offers "I don't know" below the choices too. */
    unsure?: boolean;
  } = $props();

  const inputId = $props.id();
  let base = $state.raw<QuestionAttempt>(untrack(() => createAttempt(item, { allowSkip: unsure })));
  const attempt = $derived(base.localize(wording));
  const prompt = $derived(resolvePrompt(attempt.prompt));

  function commit(next: QuestionAttempt) {
    if (next === attempt) return;
    const justAnswered = !base.answered && next.answered;
    base = next;
    if (justAnswered) {
      if (attempt.way) progress.record({ type: 'hint', hint: attempt.way });
      onanswer(next);
    }
  }
</script>

{#snippet how()}
  {#if !attempt.answered && attempt.way}<HowTo way={attempt.way} />{/if}
{/snippet}

{#snippet source()}
  {#if attempt.source}<p class="source" lang="ar" dir="rtl">{attempt.source}</p>{/if}
{/snippet}

{#snippet words(text: string, arabic: boolean, around: 'rtl' | 'ltr')}{#if arabic}<Studied text={term(text)} {around} />{:else}{term(text)}{/if}{/snippet}

<!-- For screen readers only, in the language of the interface even inside Arabic. -->
{#snippet said(text: string)}<span class="visually-hidden" lang={shownLocale()}>{text}</span>{/snippet}

{#snippet blanksIn(text: string, groups: readonly ClozeGroup[], slot: Snippet<[number]>)}
  <p class="blanks" dir={dirOf(text)}>
    {#each groups as g}<bdi lang={g.arabic ? 'ar' : shownLocale()} dir={g.arabic ? 'rtl' : 'ltr'}
        >{#each g.parts as part}{#if 'text' in part}{#if part.bold}<b>{@render words(part.text, g.arabic, dirOf(text))}</b>{:else}{@render words(part.text, g.arabic, dirOf(text))}{/if}{:else}{@render slot(part.blank)}{/if}{/each}</bdi
      >{/each}
  </p>
{/snippet}

{#snippet badge(state: 'right' | 'wrong')}
  <span class="badge {state}"><Icon name={state === 'right' ? 'check' : 'close'} /></span>
{/snippet}

<!-- Named by what is asked, or by how to answer where the text itself is the question. -->
<div class="question" role="group" aria-label={prompt || (attempt.way ? ui.how[attempt.way] : ui.numbers.title)} tabindex="-1" {@attach arrive}>
{#if attempt.kind === 'label'}
  <h2 dir={dirOf(prompt)}><Mixed text={prompt} /></h2>
  {@render how()}
  <Labels {attempt} oncommit={commit} />
{:else if attempt.kind === 'number'}
  {#if attempt.number.kind === 'build'}
    <NumberBuild attempt={attempt.number} onpick={(next) => commit(attempt.update(next))} oninspect={(next) => commit(attempt.update(next))} />
  {:else}
    <NumberAudit attempt={attempt.number} onupdate={(next) => commit(attempt.update(next))} />
  {/if}
{:else if attempt.kind === 'choice'}
  <h2 dir={dirOf(prompt)}><Mixed text={prompt} /></h2>
  {#if attempt.sentence}<Marked text={attempt.sentence} quran={attempt.quran} />{/if}
  {@render source()}
  <div class="gap">{@render how()}</div>
  <ul class="options">
    {#each attempt.options as o}
      <li>
        <button
          class={['option', o.state !== 'idle' && o.state]}
          disabled={attempt.answered}
          onclick={() => commit(attempt.pick(o.index))}
        >
          <span dir={dirOf(o.text)}><Mixed text={o.text} /></span>
          {#if attempt.answered && o.correct}<Icon name="check" />{:else if attempt.answered && o.picked}<Icon name="close" />{/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if attempt.canSkip}
    <button class="skip" onclick={() => commit(attempt.skip())}>{ui.dontKnow}</button>
  {/if}
{:else if attempt.kind === 'find'}
  <h2 dir={dirOf(prompt)}><Mixed text={prompt} /></h2>
  {@render how()}
  <div class="find" lang="ar" dir="rtl">
    {#each attempt.words as w}
      {#if w.about}
        <span class="about">{w.text}</span>
      {:else}
        <button
          class={[w.state !== 'idle' && w.state]}
          disabled={attempt.answered}
          onclick={() => commit(attempt.pick(w.index))}>{w.text}{#if w.state !== 'idle'}{@render badge(w.state)}{@render said(w.state === 'right' ? ui.right : ui.wrong)}{/if}</button
        >
      {/if}
    {/each}
  </div>
  {@render source()}
{:else if attempt.kind === 'cloze'}
  {@render how()}
  {#if attempt.sentence}
    <Marked text={attempt.sentence} quran={attempt.quran} />
    {@render source()}
  {/if}
  {#snippet bankBlank(n: number)}{const b = $derived(attempt.blanks[n]!)}<button
      class={['blank', b.text !== null && 'full', b.active && 'next', attempt.answered && (b.state === 'right' ? 'right' : 'wrong')]}
      dir="auto"
      disabled={attempt.answered || b.text === null}
      lang={b.text === null ? undefined : langOf(b.text, shownLocale())}
      onclick={() => commit(attempt.clearBlank(n))}>{#if b.text === null}{@render said(ui.emptyBlank)}{:else}{term(b.text)}{/if}{#if attempt.answered}{@render badge(b.state === 'right' ? 'right' : 'wrong')}{@render said(b.state === 'right' ? ui.right : ui.wrong)}{/if}</button
    >{/snippet}
  {@render blanksIn(attempt.text, attempt.groups, bankBlank)}
  <div class="bank" dir={dirOf(attempt.text)}>
    {#each attempt.bank as chip}
      <button
        class="chip"
        disabled={attempt.answered}
        aria-pressed={chip.used}
        dir="auto"
        lang={langOf(chip.text)}
        onclick={() => commit(attempt.toggleBank(chip.index))}>{term(chip.text)}</button
      >
    {/each}
  </div>
  {#if !attempt.answered}
    <button class="button" disabled={!attempt.canSubmit} onclick={() => commit(attempt.submit())}>{ui.check}</button>
  {/if}
{:else}
  {@render how()}
  {#snippet typedBlank()}<label
      for={inputId}
      class={['blank', attempt.typed && 'full', attempt.answered && (attempt.blankState === 'right' ? 'right' : 'wrong')]}
      dir="auto">{attempt.typed}{#if attempt.answered}{@render badge(attempt.blankState === 'right' ? 'right' : 'wrong')}{/if}</label
    >{/snippet}
  <form onsubmit={(e) => { e.preventDefault(); commit(attempt.submit()); }}>
    {@render blanksIn(attempt.text, attempt.groups, typedBlank)}
    <span id="{inputId}-name" hidden>{ui.typeHere}</span>
    <input
      id={inputId}
      value={attempt.typed}
      oninput={(e) => commit(attempt.setInput(e.currentTarget.value))}
      readonly={attempt.answered}
      dir="rtl"
      lang="ar"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="done"
      placeholder={ui.typeHere}
      aria-labelledby="{inputId}-name"
    />
    {#if !attempt.answered}
      <button class="button" type="submit" disabled={!attempt.canSubmit}>{ui.check}</button>
      <button class="skip" type="button" onclick={() => commit(attempt.skip())}>{ui.dontKnow}</button>
    {/if}
  </form>
{/if}
</div>

<style>
  .question {
    outline: none;
  }
  h2 {
    white-space: pre-line;
    font-size: var(--text-lead);
    font-weight: 600;
    line-height: 1.8;
    margin-bottom: 0.75rem;
  }

  .options {
    display: grid;
    gap: 0.625rem;
  }
  .gap {
    margin-top: 1.25rem;
  }
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    width: 100%;
    min-height: 3.5rem;
    padding: 0.6rem 1rem;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
    font-size: var(--text-lead);
  }

  .find {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
    font: 400 var(--naskh-sentence)/1.75 var(--naskh);
  }
  .find button {
    position: relative;
    padding: 0 0.4em;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
  }

  .about {
    padding: 0 0.4em;
    text-decoration: underline;
    text-decoration-thickness: 3px;
    text-underline-offset: 0.45em;
  }
  .source {
    margin-top: 0.6rem;
    color: var(--muted);
    font-size: var(--text-small);
  }

  .blanks {
    font-size: var(--text-lead);
    line-height: 2.5;
    white-space: pre-line;
  }
  .blank {
    position: relative;
    display: inline-block;
    min-width: 4.5rem;
    min-height: 2.6rem;
    margin-inline: 0.2rem;
    padding: 0 0.6rem;
    border-radius: 0.5rem;
    background: var(--tint);
    box-shadow: inset 0 -2px 0 var(--control);
    line-height: 2.6rem;
    text-align: center;
    vertical-align: middle;
  }
  .full {
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .next {
    box-shadow: inset 0 0 0 3px var(--ink);
  }
  .bank {
    display: flex;
    flex-wrap: wrap;
    gap: 0.625rem;
    margin: 1.75rem 0;
  }
  .chip {
    min-height: 3rem;
    padding: 0.25rem 1.1rem;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
    font-size: var(--text-lead);
  }
  .chip[aria-pressed='true'] {
    background: none;
    box-shadow: inset 0 0 0 1.5px var(--line);
    color: transparent;
  }

  input {
    width: 100%;
    min-height: 3.5rem;
    margin: 1.5rem 0 1rem;
    padding: 0.5rem 1rem;
    border: 1.5px solid var(--control);
    border-radius: 0.75rem;
    background: var(--raised);
    font-size: var(--text-lead);
  }
  input::placeholder {
    color: var(--muted);
    font-size: var(--text-body);
  }
  .skip {
    display: block;
    width: 100%;
    min-height: 3rem;
    margin-top: 0.25rem;
    text-align: center;
    color: var(--muted);
  }

  /* On the corner, so that the sentence does not move when the answer is marked. */
  .badge {
    position: absolute;
    top: -0.5rem;
    inset-inline-end: -0.4rem;
    display: grid;
    place-items: center;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 50%;
    line-height: 1;
  }
  .badge :global(svg) {
    width: 0.875rem;
    height: 0.875rem;
  }

  @media (forced-colors: active) {
    .next {
      border-width: 3px;
    }
    /* Tall letters: the ground that is forced behind text would cut the border. */
    .find button {
      forced-color-adjust: none;
      background: Canvas;
      box-shadow: none;
      color: CanvasText;
    }
    .badge {
      forced-color-adjust: none;
    }
    /* A word already used, not a choice. */
    .chip[aria-pressed='true'] {
      border: 1px dashed GrayText;
      background: Canvas;
      color: GrayText;
    }
  }

  /* After the class rules above, so the result always shows. */
  .right.right {
    background: var(--right-tint);
    box-shadow: inset 0 0 0 2px var(--right);
    color: var(--right);
  }
  .wrong.wrong {
    background: var(--wrong-tint);
    box-shadow: inset 0 0 0 2px var(--wrong);
    color: var(--wrong);
  }
  .badge.badge.right {
    background: var(--right);
    box-shadow: none;
    color: var(--ground);
  }
  .badge.badge.wrong {
    background: var(--wrong);
    box-shadow: none;
    color: var(--ground);
  }
</style>
