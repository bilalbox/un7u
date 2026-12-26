<script lang="ts">
  /**
   * A sentence whose words are each given an option: their role or their ending.
   * One word is asked at a time (outlined); an option goes on it, and the next
   * word is asked. Any word can be tapped to change it.
   */
  import { untrack } from 'svelte';
  import type { LabelQuestion } from '../content/types';
  import { MARKS, checkLabels } from '../lib/labels';
  import { term } from '../lib/terms';
  import { ui } from '../ui';

  let { question, onanswer }: { question: LabelQuestion; onanswer: (correct: boolean) => void } = $props();
  const q = untrack(() => question);
  const asked = q.words.flatMap((w, i) => (w.answer === undefined ? [] : [i]));

  let given = $state<(string | null)[]>(q.words.map(() => null));
  let at = $state(asked[0]!);
  let marks = $state<boolean[]>();

  const full = $derived(asked.every((i) => given[i] !== null));

  function put(option: string) {
    if (marks) return;
    given[at] = option;
    // On to the next word that has none, after this one and then from the start.
    at = [...asked.filter((i) => i > at), ...asked].find((i) => given[i] === null) ?? at;
  }

  function check() {
    marks = checkLabels(q, given);
    onanswer(marks.every(Boolean));
  }

  const shown = (i: number): string => {
    const w = q.words[i]!;
    return w.forms?.[(marks ? w.answer : given[i]) ?? ''] ?? w.text;
  };
  const name = (option: string | null | undefined): string => (option ? term(option) : ui.emptyBlank);
  const mark = (option: string): string => `ـ${MARKS[option as keyof typeof MARKS][0]}`;
</script>

<div class={['sentence', q.kind]} lang="ar" dir="rtl">
  {#each q.words as w, i}
    {#if w.answer === undefined}
      <span class="plain"><span class="word">{w.text}</span>{#if w.role}<span class="role">{term(w.role)}</span>{/if}</span>
    {:else}
      {const wrong = $derived(marks && !marks[i])}
      <button
        class={[marks ? (wrong ? 'wrong' : 'right') : i === at && 'at']}
        disabled={!!marks}
        aria-pressed={!marks && i === at}
        aria-label="{shown(i)}{w.role ? ` (${term(w.role)})` : ''}: {name(given[i])}{wrong ? `. ${ui.answerIs} ${name(w.answer)}` : ''}"
        onclick={() => (at = i)}
      >
        <span class="word">{shown(i)}</span>
        {#if w.role}<span class="role">{term(w.role)}</span>{/if}
        {#if q.kind === 'roles' || wrong}
          <span class={['given', wrong && 'missed']}>{given[i] ? term(given[i]) : '\u00a0'}</span>
        {/if}
        {#if wrong}<span class="answer">{name(w.answer)}</span>{/if}
      </button>
    {/if}
  {/each}
</div>

{#if !marks}
  <div class={['options', q.kind]} lang="ar" dir="rtl">
    {#each q.options as option}
      <button class="chip" aria-pressed={given[at] === option} onclick={() => put(option)}>
        {#if q.kind === 'endings'}<span class="mark" aria-hidden="true">{mark(option)}</span>{/if}{term(option)}
      </button>
    {/each}
  </div>
  <button class="button" disabled={!full} onclick={check}>{ui.check}</button>
{/if}

<style>
  .sentence {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .word {
    font: 400 2.1rem/1.75 var(--naskh);
  }
  .plain {
    display: grid;
    justify-items: center;
    align-content: start;
    padding: 0.35rem 0.3rem 0;
  }
  .sentence button {
    display: grid;
    justify-items: center;
    align-content: start;
    min-width: 5.5rem;
    padding: 0.35rem 0.6rem 0.5rem;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
    text-align: center;
  }
  .sentence .at {
    box-shadow: inset 0 0 0 3px var(--ink);
  }
  .role {
    color: var(--muted);
    font-size: 0.9375rem;
    line-height: 1.6;
  }
  .given {
    min-width: 100%;
    padding-inline: 0.4rem;
    border-radius: 0.4rem;
    background: var(--tint);
    line-height: 1.75;
  }
  .right .given,
  .wrong .given {
    background: none;
  }
  .missed {
    text-decoration: line-through;
  }
  .answer {
    color: var(--right);
    font-weight: 600;
    line-height: 1.75;
  }
  .sentence .right {
    background: var(--right-tint);
    box-shadow: inset 0 0 0 2px var(--right);
    color: var(--right);
  }
  .sentence .wrong {
    background: var(--wrong-tint);
    box-shadow: inset 0 0 0 2px var(--wrong);
    color: var(--wrong);
  }
  .right .role,
  .wrong .role {
    color: inherit;
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.625rem;
    margin: 1.75rem 0;
  }
  .options.endings {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
  }
  .chip {
    min-height: 3rem;
    padding: 0.25rem 1.1rem;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
    font-size: 1.125rem;
    text-align: center;
  }
  .endings .chip {
    padding-inline: 0.25rem;
    font-size: 1rem;
  }
  .chip[aria-pressed='true'] {
    background: var(--tint);
    box-shadow: inset 0 0 0 2px var(--ink);
  }
  .mark {
    display: block;
    font: 700 2rem/1.5 var(--naskh);
  }
</style>
