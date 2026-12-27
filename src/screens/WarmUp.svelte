<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { VocabWord } from '../content/types';
  import Question from '../components/Question.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { catalog } from '../lib/catalog';
  import { progress } from '../lib/progress.svelte';
  import type { QuestionAttempt } from '../lib/question';
  import type { Path } from '../lib/router.svelte';
  import { createWarmUpSession } from '../lib/session';
  import { backToArabic, meaningLocale, type HelpLocale } from '../lib/display.svelte';
  import { ui } from '../ui';

  /** Asks the words of a lesson before it, in any language but Arabic, or in the help language. It can be skipped, and gives no score. */
  let {
    words,
    ondone,
    title = ui.wordsTitle,
    doneLabel = ui.toLesson,
    skipLabel = ui.skipWords,
    back = '',
  }: {
    words: VocabWord[];
    ondone: () => void;
    title?: string;
    doneLabel?: string;
    skipLabel?: string;
    back?: Path;
  } = $props();

  let session = $state.raw(untrack(() => createWarmUpSession(words, { progress, onStep: backToArabic })));
  let nextButton = $state<HTMLButtonElement>();
  let navEl = $state<HTMLElement>();

  const queue = $derived(session.queue);
  const rawLocale = $derived(meaningLocale());
  const helpLang = $derived<HelpLocale | null>(rawLocale === 'ar' ? null : rawLocale);
  const word = $derived(queue.current);
  const item = $derived(word && helpLang ? catalog.wordItem(word, helpLang) : null);

  async function onanswer(attempt: QuestionAttempt) {
    session = session.answer(Boolean(attempt.result?.correct));
    await tick();
    const pinned = navEl ? getComputedStyle(navEl).position === 'sticky' : true;
    nextButton?.focus({ preventScroll: pinned });
  }

  function next() {
    if (queue.isLast) return ondone();
    session = session.advance();
    window.scrollTo(0, 0);
  }
</script>

<main class="page">
  {#if helpLang && word && item}
    <TopBar label={title} done={queue.solved} total={queue.total} {back} />
    <div class="step">
      <h1 class="visually-hidden">{title}</h1>
      <p class="note">{queue.isRetry ? ui.wordRetry : title}</p>
      {#key queue.at}<Question {item} {onanswer} unsure />{/key}
    </div>

    <nav class="sticky-nav" bind:this={navEl}>
      <p class={['verdict', queue.lastCorrect ? 'right' : 'wrong']} aria-live="polite">
        {#if queue.lastCorrect}{ui.right}{:else if queue.lastCorrect === false}{ui.answerIs} {word.meaning[helpLang]}{/if}
      </p>
      {#if queue.answered}
        <button class="button" bind:this={nextButton} onclick={next}>{queue.isLast ? doneLabel : ui.next}</button>
      {/if}
      <button class="skip" onclick={ondone}>{skipLabel}</button>
    </nav>
  {:else}
    <TopBar label={title} done={0} total={1} {back} />
    <div class="step"></div>
    <nav class="sticky-nav" bind:this={navEl}>
      <button class="button" onclick={ondone}>{skipLabel}</button>
    </nav>
  {/if}
</main>

<style>
  .page {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    padding-bottom: calc(0.75rem + env(safe-area-inset-bottom));
  }
  .step {
    flex: 1;
  }
  .note {
    color: var(--muted);
    font-size: var(--text-small);
  }
  nav {
    position: sticky;
    bottom: 0;
    z-index: 2;
    padding-top: 0.5rem;
    background: var(--ground);
  }
  @media (max-height: 30rem) {
    nav {
      position: static;
    }
  }
  .verdict {
    margin-bottom: 0.5rem;
    font-weight: 600;
  }
  .right {
    color: var(--right);
  }
  .wrong {
    color: var(--wrong);
  }
  .skip {
    width: 100%;
    min-height: 3rem;
    margin-top: 0.25rem;
    color: var(--muted);
    text-align: center;
  }
</style>
