<script lang="ts">
  import Mixed from '../components/Mixed.svelte';
  import HelpToggle from '../components/HelpToggle.svelte';
  import Icon from '../components/Icon.svelte';
  import type { Collection } from '../content/types';
  import { drillStatus, nextUnlock } from '../lib/progress.svelte';
  import { helpLocale } from '../lib/settings.svelte';
  import { term } from '../lib/terms';
  import { dirOf } from '../lib/text';
  import { digits, ui } from '../ui';

  const rows = $derived(
    (['quran', 'hadith', 'hikam'] satisfies Collection[]).map((id) => ({ id, ...drillStatus(id) })),
  );
  const unlock = $derived(nextUnlock());
</script>

<main class="page">
  <header class={[helpLocale() && 'pinned']} dir={helpLocale() ? 'rtl' : undefined}>
    <a href="#home" aria-label={ui.home}><Icon name="close" /></a>
    <h1><bdi dir={dirOf(ui.drills)}><Mixed text={ui.drills} /></bdi></h1>
    <HelpToggle />
  </header>
  <p class="note"><Mixed text={ui.drillsNote} /></p>

  {#if unlock}
    <p class="note"><Mixed text={ui.tryNote} /></p>
    <p class="unlock">
      {ui.unlock(digits(unlock.words))}
      {#each unlock.lessons as lesson, i}{i ? ui.listComma : ' '}<a lang="ar" dir="rtl" href="#lesson-{lesson.id}">{term(lesson.title)}</a>{/each}
    </p>
  {/if}

  {#each rows as row}
    <section>
      <h2>{ui.collections[row.id]}</h2>
      {#if row.open}
        <p>{ui.wordsOpen(digits(row.open), digits(row.total))}</p>
        <p>{ui.wordsKnown(digits(row.known))}</p>
        <a class="button" href="#drill-{row.id}">{ui.practise}</a>
      {:else}
        <p>{ui.drillsLocked}</p>
      {/if}
      {#if row.open < row.total}<a class="button quiet" href="#try-{row.id}">{ui.tryAny}</a>{/if}
    </section>
  {/each}
</main>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  header a {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-inline-start: -0.6rem;
  }
  h1 {
    flex: 1;
    font-size: 1.375rem;
    font-weight: 600;
  }
  .note {
    color: var(--muted);
  }
  .note + .note {
    margin-top: 0.5rem;
  }
  .button + .button {
    margin-top: 0.625rem;
  }
  .unlock {
    margin-top: 1rem;
  }
  .unlock a {
    display: inline-block;
    padding-block: 0.35rem;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 0.35em;
  }
  section {
    margin-top: 1.5rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--line);
  }
  h2 {
    font: 700 1.9rem/1.7 var(--naskh);
  }
  section p {
    color: var(--muted);
  }
  .button {
    margin-top: 0.9rem;
  }
</style>
