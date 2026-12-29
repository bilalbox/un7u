<script lang="ts">
  import { tick, untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import ScreenHeader from '../components/ScreenHeader.svelte';
  import Title from '../components/Title.svelte';
  import { appCurriculum } from '../lib/curriculum';
  import { meaningLocale } from '../lib/display.svelte';
  import { progress } from '../lib/progress.svelte';
  import { HOME_ROUTE, href } from '../lib/route';
  import { go } from '../lib/router.svelte';
  import { vocabularyOverview, type WordFilter } from '../lib/words';
  import { digits, lessonTitle, ui, uiTitle } from '../ui';
  import WarmUp from './WarmUp.svelte';

  let { review = false }: { review?: boolean } = $props();

  const snap = $derived(progress.snapshot());
  const overview = $derived(vocabularyOverview(meaningLocale(), snap.lessons, snap.words));

  const initialOverview = untrack(() => {
    const s = progress.snapshot();
    return vocabularyOverview(meaningLocale(), s.lessons, s.words);
  });

  let filter = $state<WordFilter>(initialOverview.defaultFilter);
  const shown = $derived(overview.wordsFor(filter));
  let filters = $state<HTMLElement>();

  async function mark(wordId: string, known: boolean) {
    progress.record({ type: 'word', wordId, correct: known });
    await tick();
    // The word may have left the list, with the button that had the focus.
    if (document.activeElement === document.body) filters?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }
</script>

{#if review && initialOverview.locale && initialOverview.reviewBatch.length}
  <WarmUp
    words={initialOverview.reviewBatch}
    locale={initialOverview.locale}
    ondone={() => go({ name: 'words' })}
    title={uiTitle((s) => s.vocabReviewTitle)}
    doneLabel={ui.vocabBack}
    skipLabel={ui.vocabBack}
    back={{ name: 'words' }}
  />
{:else}
  <main class="page">
    <ScreenHeader>
      {#snippet title()}<Title title={uiTitle((s) => s.vocab)} />{/snippet}
    </ScreenHeader>

    {#if !overview.locale}
      <p class="note">{ui.vocabNeedHelp}</p>
      <a class="button" href={href({ name: 'options' })}>{ui.settings}</a>
      <a class="button quiet" href={href(HOME_ROUTE)}>{ui.home}</a>
    {:else if !overview.pool.length}
      <p class="note">{ui.vocabEmpty}</p>
      <a class="button" href={href({ name: 'lesson', id: snap.currentLesson.id })}>{ui.start}</a>
    {:else}
      {#if overview.reviewBatch.length > 0}
        <a class="button" href={href({ name: 'words-review' })}>{ui.vocabReviewBtn(digits(overview.reviewBatch.length))}</a>
      {:else}
        <p class="note">{ui.vocabNothingDue}</p>
      {/if}

      <div class="filters" bind:this={filters} role="group" aria-label={ui.vocab}>
        {#each ['missed', 'unseen', 'known', 'all'] as const as key}
          <button aria-pressed={filter === key} onclick={() => (filter = key)}>
            {ui.vocabFilters[key]} ({digits(overview.counts[key])})
          </button>
        {/each}
      </div>

      <ul>
        {#each shown as w (w.id)}
          {const state = $derived(snap.words.get(w.id))}
          <li>
            <div class="info">
              <span class="word" id="word-{w.id}" lang="ar" dir="rtl">{w.text}</span>
              <span class="meaning" lang={overview.locale} dir="ltr">{w.meaning[overview.locale]}</span>
              <span class="from"><Title title={lessonTitle(appCurriculum.getLesson(w.lesson)!)} inline /></span>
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
