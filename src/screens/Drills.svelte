<script lang="ts">
  import DrillStyleBar from '../components/DrillStyleBar.svelte';
  import Mixed from '../components/Mixed.svelte';
  import ScreenHeader from '../components/ScreenHeader.svelte';
  import type { Collection } from '../content/types';
  import { numberDrillOverview } from '../lib/number-session';
  import { progress } from '../lib/progress.svelte';
  import { href, type DrillStyle } from '../lib/route';
  import { dirOf } from '../lib/text';
  import { digits, ui } from '../ui';

  let style = $state<DrillStyle>('mixed');
  const withStyle = () => (style === 'mixed' ? undefined : style);

  const snap = $derived(progress.snapshot());
  const numOverview = $derived(numberDrillOverview(progress));
  const rows = $derived(
    (['quran', 'hadith', 'hikam'] satisfies Collection[]).map((id) => ({ id, ...snap.drills[id] })),
  );
  const unlock = $derived(snap.nextUnlock);
</script>

<main class="page">
  <ScreenHeader>
    {#snippet title()}<bdi dir={dirOf(ui.drills)}><Mixed text={ui.drills} /></bdi>{/snippet}
  </ScreenHeader>
  <p class="note"><Mixed text={ui.drillsNote} /></p>

  <DrillStyleBar value={style} showNote onselect={(next) => (style = next)} />

  {#if unlock}
    <p class="note"><Mixed text={ui.tryNote} /></p>
    <p class="unlock">
      {ui.unlock(digits(unlock.words))}
      {#each unlock.lessons as lesson, i}{i ? ui.listComma : ' '}<a href={href({ name: 'lesson', id: lesson.id })}><Mixed text={lesson.title} /></a>{/each}
    </p>
  {/if}

  {#each rows as row}
    <section>
      <h2 lang="ar" dir="rtl">{ui.collections[row.id]}</h2>
      {#if row.open}
        <p>{ui.wordsOpen(digits(row.open), digits(row.total))}</p>
        <p>{ui.wordsKnown(digits(row.known))}</p>
        <a class="button" href={href({ name: 'drill', collection: row.id, style: withStyle() })}>{ui.practise}</a>
      {:else}
        <p>{ui.drillsLocked}</p>
      {/if}
      {#if row.open < row.total}<a class="button quiet" href={href({ name: 'try', from: row.id, query: '', style: withStyle() })}>{ui.tryAny}</a>{/if}
    </section>
  {/each}

  <section>
    <h2 dir={dirOf(ui.numbers.title)}><Mixed text={ui.numbers.title} /></h2>
    {#if numOverview.unlocked}
      <p>{ui.numbers.answered(digits(numOverview.answered), digits(numOverview.total))}</p>
      <a class="button" href={href({ name: 'drill-numbers' })}>{ui.practise}</a>
    {:else}
      <p>{ui.numbers.locked}</p>
      <a class="button quiet" href={href({ name: 'try-numbers' })}>{ui.numbers.tryButton}</a>
    {/if}
  </section>
</main>

<style>
  .note {
    color: var(--muted);
  }
  .button + .button {
    margin-top: 0.625rem;
  }
  .unlock {
    margin-top: 0.75rem;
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
    font: 700 var(--naskh-verse)/1.7 var(--naskh);
  }
  section p {
    color: var(--muted);
  }
  .button {
    margin-top: 0.9rem;
  }
</style>
