<script lang="ts">
  /**
   * Stateless view for a whole-sentence LabelAttempt (roles or endings).
   * All cursor advancement, vocalized form selection, and grading live inside
   * `src/lib/question/attempt.ts`.
   */
  import type { LabelAttempt, QuestionAttempt } from '../lib/question';
  import { shownLocale, term } from '../lib/display.svelte';
  import { ui } from '../ui';

  let { attempt, oncommit }: { attempt: LabelAttempt; oncommit: (next: QuestionAttempt) => void } = $props();
</script>

<!-- For screen readers only, in the language of the interface even inside Arabic. -->
{#snippet said(text: string)}<span class="visually-hidden" lang={shownLocale()}>{text}</span>{/snippet}

<div class={['sentence', attempt.labelKind]} lang="ar" dir="rtl">
  {#each attempt.words as w}
    {#if !w.asked}
      <span class="plain"><span class="word">{w.text}</span>{#if w.role}<span class="role">{term(w.role)}</span>{/if}</span>
    {:else}
      <button
        class={[w.state !== 'pending' ? w.state : w.active && 'at']}
        disabled={attempt.answered}
        aria-pressed={w.active}
        onclick={() => oncommit(attempt.selectWord(w.index))}
      >
        <span class="word">{w.shownText}</span>
        {#if w.role}<span class="role">{term(w.role)}</span>{/if}
        {#if attempt.labelKind === 'roles' || w.state === 'wrong'}
          <span class={['given', w.state === 'wrong' && 'missed']}>{#if w.given}{term(w.given)}{:else}&nbsp;{@render said(ui.emptyBlank)}{/if}</span>
        {:else if w.given}<span class="visually-hidden">{term(w.given)}</span>
        {:else}{@render said(ui.emptyBlank)}{/if}
        {#if w.state === 'right'}{@render said(ui.right)}{:else if w.state === 'wrong'}{@render said(ui.answerIs)}<span class="answer">{term(w.answer!)}</span>{/if}
      </button>
    {/if}
  {/each}
</div>

{#if !attempt.answered}
  <div class={['options', attempt.labelKind]} lang="ar" dir="rtl">
    {#each attempt.options as o}
      <button class="chip" aria-pressed={o.selected} onclick={() => oncommit(attempt.assign(o.value))}>
        {#if o.mark}<span class="mark" aria-hidden="true">{o.mark}</span>{/if}{term(o.value)}
      </button>
    {/each}
  </div>
  <button class="button" disabled={!attempt.canSubmit} onclick={() => oncommit(attempt.submit())}>{ui.check}</button>
{/if}

<style>
  .sentence {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .word {
    font: 400 var(--naskh-sentence)/1.75 var(--naskh);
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
    font-size: var(--text-small);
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
    font-size: var(--text-lead);
    text-align: center;
  }
  .endings .chip {
    padding-inline: 0.25rem;
    font-size: var(--text-body);
  }
  .chip[aria-pressed='true'] {
    background: var(--tint);
    box-shadow: inset 0 0 0 2px var(--ink);
  }
  .mark {
    display: block;
    font: 700 var(--naskh-sentence)/1.5 var(--naskh);
  }
</style>
