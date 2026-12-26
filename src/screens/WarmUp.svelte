<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { VocabWord } from '../content/types';
  import Question from '../components/Question.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { shuffle } from '../lib/questions';
  import { backToArabic, meaningLocale, type HelpLocale } from '../lib/settings.svelte';
  import { recordWord, wordQuestion } from '../lib/words.svelte';
  import { ui } from '../ui';

  /** Asks the words of a lesson before it, in any language but Arabic, or in the help language. It can be skipped, and gives no score. */
  let { words, ondone }: { words: VocabWord[]; ondone: () => void } = $props();

  const total = untrack(() => words.length);
  let queue = $state.raw(untrack(() => shuffle(words)));
  let at = $state(0);
  let result = $state<boolean | null>(null);
  let nextButton = $state<HTMLButtonElement>();

  const word = $derived(queue[at]!);
  const locale = $derived(meaningLocale() as HelpLocale);
  const item = $derived(wordQuestion(word, locale, () => ui.wordMeaning));
  /** Missed words come back at the end until they are answered right. */
  const retry = $derived(at >= total);
  const solved = $derived(at - (queue.length - total) + (result !== null ? 1 : 0));

  async function onanswer(right: boolean) {
    result = right;
    // Right only after being told the answer is not yet knowing the word.
    if (!retry) recordWord(word, right);
    if (!right) queue = [...queue, word];
    await tick();
    nextButton?.focus({ preventScroll: true });
  }

  function next() {
    if (at + 1 >= queue.length) return ondone();
    backToArabic();
    result = null;
    at++;
    window.scrollTo(0, 0);
  }
</script>

<main class="page">
  <TopBar label={ui.wordsTitle} done={solved} {total} />
  <div class="step">
    <p class="note">{retry ? ui.wordRetry : ui.wordsTitle}</p>
    {#key at}<Question {item} {onanswer} unsure />{/key}
  </div>

  <nav>
    <p class={['verdict', result ? 'right' : 'wrong']} aria-live="polite">
      {#if result}{ui.right}{:else if result === false}{ui.answerIs} {word.meaning[locale]}{/if}
    </p>
    {#if result !== null}
      <button class="button" bind:this={nextButton} onclick={next}>{at + 1 >= queue.length ? ui.toLesson : ui.next}</button>
    {/if}
    <button class="skip" onclick={ondone}>{ui.skipWords}</button>
  </nav>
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
    font-size: 0.9375rem;
  }
  nav {
    position: sticky;
    bottom: 0;
    padding-top: 0.5rem;
    background: var(--ground);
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
