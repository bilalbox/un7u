<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { VocabWord } from '../content/types';
  import Question from '../components/Question.svelte';
  import ReportAbout from '../components/ReportAbout.svelte';
  import Title from '../components/Title.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { backToArabic, type HelpLocale } from '../lib/display.svelte';
  import { progress } from '../lib/progress.svelte';
  import type { QuestionAttempt } from '../lib/question';
  import { HOME_ROUTE, type Route } from '../lib/route';
  import { createWarmUpSession } from '../lib/session';
  import { ui, uiTitle, type TitlePair } from '../ui';

  /** Asks the words of a lesson before it, in any language but Arabic, or in the help language. It can be skipped, and gives no score. */
  let {
    words,
    locale,
    ondone,
    title,
    doneLabel = ui.toLesson,
    skipLabel = ui.skipWords,
    back = HOME_ROUTE,
  }: {
    words: readonly VocabWord[];
    locale: HelpLocale;
    ondone: () => void;
    title?: TitlePair;
    doneLabel?: string;
    skipLabel?: string;
    back?: Route;
  } = $props();

  let session = $state.raw(untrack(() => createWarmUpSession(words, { progress, locale, onStep: backToArabic })));
  let nextButton = $state<HTMLButtonElement>();
  let navEl = $state<HTMLElement>();

  const heading = $derived(title ?? uiTitle((s) => s.wordsTitle));
  const queue = $derived(session.queue);
  const current = $derived(queue.current);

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
  {#if current}
    <ReportAbout about={`word/${current.word.id}`} />
    <TopBar done={queue.solved} total={queue.total} {back} />
    <div class="step">
      <h1 class="visually-hidden"><Title title={heading} /></h1>
      <p class="note">{#if queue.isRetry}{ui.wordRetry}{:else}<Title title={heading} />{/if}</p>
      {#key queue.at}<Question item={current.item} {onanswer} unsure />{/key}
    </div>

    <nav class="sticky-nav" bind:this={navEl}>
      <p class={['verdict', queue.lastCorrect ? 'right' : 'wrong']} aria-live="polite">
        {#if queue.lastCorrect}{ui.right}{:else if queue.lastCorrect === false}{ui.answerIs} {current.word.meaning[session.locale]}{/if}
      </p>
      {#if queue.answered}
        <button class="button" bind:this={nextButton} onclick={next}>{queue.isLast ? doneLabel : ui.next}</button>
      {/if}
      <button class="skip" onclick={ondone}>{skipLabel}</button>
    </nav>
  {:else}
    <TopBar done={0} total={1} {back} />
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
