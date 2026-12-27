<script lang="ts">
  import { tick, untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import ScreenHeader from '../components/ScreenHeader.svelte';
  import { getLesson } from '../content';
  import { meaningLocale, term, type HelpLocale } from '../lib/display.svelte';
  import { progress } from '../lib/progress.svelte';
  import { go } from '../lib/router.svelte';
  import { filterWords, scopedVocabulary, wordsToReview, type WordFilter } from '../lib/words';
  import { digits, ui } from '../ui';
  import WarmUp from './WarmUp.svelte';

  let { review = false }: { review?: boolean } = $props();

  const rawLocale = $derived(meaningLocale());
  const helpLang = $derived<HelpLocale | null>(rawLocale === 'ar' ? null : rawLocale);
  const snap = $derived(progress.snapshot());

  const initialBatch = untrack(() =>
    review ? wordsToReview(meaningLocale(), progress.snapshot().lessons, progress.snapshot().words) : [],
  );

  const pool = $derived(scopedVocabulary(snap.lessons, snap.words));
  const counts = $derived({
    missed: filterWords(pool, snap.words, 'missed').length,
    unseen: filterWords(pool, snap.words, 'unseen').length,
    known: filterWords(pool, snap.words, 'known').length,
    all: pool.length,
  });
  const reviewBatch = $derived(helpLang ? wordsToReview(rawLocale, snap.lessons, snap.words) : []);

  let filter = $state<WordFilter>(
    untrack(() => {
      const s = progress.snapshot();
      const p = scopedVocabulary(s.lessons, s.words);
      if (filterWords(p, s.words, 'missed').length > 0) return 'missed';
      if (filterWords(p, s.words, 'unseen').length > 0) return 'unseen';
      return 'all';
    }),
  );

  const shown = $derived(filterWords(pool, snap.words, filter));
  let filters = $state<HTMLElement>();

  async function mark(wordId: string, known: boolean) {
    progress.record({ type: 'word', wordId, correct: known });
    await tick();
    // The word may have left the list, with the button that had the focus.
    if (document.activeElement === document.body) filters?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }
</script>

{#if review && helpLang && initialBatch.length}
  <WarmUp
    words={initialBatch}
    ondone={() => go('words')}
    title={ui.vocabReviewTitle}
    doneLabel={ui.vocabBack}
    skipLabel={ui.vocabBack}
    back="words"
  />
{:else}
  <main class="page">
    <ScreenHeader>
      {#snippet title()}<bdi>{ui.vocab}</bdi>{/snippet}
    </ScreenHeader>

    {#if !helpLang}
      <p class="note">{ui.vocabNeedHelp}</p>
      <a class="button" href="#options">{ui.settings}</a>
      <a class="button quiet" href="#home">{ui.home}</a>
    {:else if !pool.length}
      <p class="note">{ui.vocabEmpty}</p>
      <a class="button" href="#lesson-{snap.currentLesson.id}">{ui.start}</a>
    {:else}
      {#if reviewBatch.length > 0}
        <a class="button" href="#words-review">{ui.vocabReviewBtn(digits(reviewBatch.length))}</a>
      {:else}
        <p class="note">{ui.vocabNothingDue}</p>
      {/if}

      <div class="filters" bind:this={filters} role="group" aria-label={ui.vocab}>
        {#each ['missed', 'unseen', 'known', 'all'] as const as key}
          <button aria-pressed={filter === key} onclick={() => (filter = key)}>
            {ui.vocabFilters[key]} ({digits(counts[key])})
          </button>
        {/each}
      </div>

      <ul>
        {#each shown as w (w.id)}
          {const state = $derived(snap.words.get(w.id))}
          <li>
            <div class="info">
              <span class="word" id="word-{w.id}" lang="ar" dir="rtl">{w.text}</span>
              <span class="meaning" lang={helpLang} dir="ltr">{w.meaning[helpLang]}</span>
              <span class="from"><bdi lang="ar" dir="rtl">{term(getLesson(w.lesson)?.title ?? '')}</bdi></span>
            </div>
            <button
              class="toggle"
              aria-pressed={state === 'known'}
              aria-describedby="word-{w.id}"
              onclick={() => mark(w.id, state !== 'known')}
            >
              {#if state === 'known'}<Icon name="check" />{/if}{ui.vocabMarkKnown}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </main>
{/if}

<style>
  .note {
    margin-bottom: 1rem;
    color: var(--muted);
    font-size: var(--text-small);
  }
  .button + .button {
    margin-top: 0.625rem;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1.25rem;
  }
  .filters button {
    min-height: 2.75rem;
    padding-inline: 0.9rem;
    border-radius: 0.75rem;
    box-shadow: inset 0 0 0 1.5px var(--control);
  }
  .filters button[aria-pressed='true'] {
    background: var(--ink);
    color: var(--on-ink);
    box-shadow: none;
  }
  ul {
    margin: 1.25rem 0;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-block: 0.75rem;
    border-top: 1px solid var(--line);
  }
  li:last-child {
    border-bottom: 1px solid var(--line);
  }
  .info {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.125rem;
    min-width: 0;
    flex: 1;
  }
  .word {
    font: 400 var(--naskh-item)/1.6 var(--naskh);
  }
  .meaning {
    font-size: var(--text-body);
  }
  .from {
    color: var(--muted);
    font-size: var(--text-small);
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex: none;
    min-height: 2.75rem;
    padding-inline: 0.9rem;
    border-radius: 0.75rem;
    box-shadow: inset 0 0 0 1.5px var(--control);
    font-size: var(--text-small);
  }
  .toggle :global(svg) {
    width: 1.125rem;
    height: 1.125rem;
  }
  .toggle[aria-pressed='true'] {
    background: var(--ink);
    color: var(--on-ink);
    box-shadow: none;
  }
</style>
