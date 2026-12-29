<script lang="ts">
  import DrillStyleBar from '../components/DrillStyleBar.svelte';
  import Mixed from '../components/Mixed.svelte';
  import ScreenHeader from '../components/ScreenHeader.svelte';
  import Title from '../components/Title.svelte';
  import type { Collection } from '../content/types';
  import { appCurriculum } from '../lib/curriculum';
  import { NUMBERS_LESSON_ID } from '../lib/number-attempt';
  import { numberDrillOverview } from '../lib/number-session';
  import { progress } from '../lib/progress.svelte';
  import { href, type DrillStyle } from '../lib/route';
  import { digits, lessonTitle, ui, uiTitle } from '../ui';

  let style = $state<DrillStyle>('mixed');
  const withStyle = () => (style === 'mixed' ? undefined : style);

  const snap = $derived(progress.snapshot());
  const numOverview = $derived(numberDrillOverview(progress));
  const rows = $derived(
    (['quran', 'hadith', 'hikam'] satisfies Collection[]).map((id) => ({ id, ...snap.drills[id] })),
  );
  const coming = $derived(snap.nextUnlock);
  const numbersLesson = appCurriculum.getLesson(NUMBERS_LESSON_ID)!;
</script>

<main class="page">
  <ScreenHeader>
    {#snippet title()}<Title title={uiTitle((s) => s.drills)} />{/snippet}
  </ScreenHeader>
  {#if rows.some((row) => row.open)}<p class="note"><Mixed text={ui.drillsNote} /></p>{/if}

  <DrillStyleBar value={style} showNote onselect={(next) => (style = next)} />

  {#if coming}
    <p class="note"><Mixed text={ui.tryNote} /></p>
    <p class="prepare">
      {ui.coverMore(digits(coming.words))}
      {#each coming.lessons as lesson, i}{i ? ui.listComma : ' '}<a href={href({ name: 'lesson', id: lesson.id })}><Title title={lessonTitle(lesson)} inline /></a>{/each}
    </p>
  {/if}

  {#each rows as row}
    <section>
      <h2><Title title={uiTitle((s) => s.collections[row.id])} /></h2>
      {#if row.open}
        <p>{ui.wordsCovered(digits(row.open), digits(row.total))}</p>
        <p>{ui.wordsKnown(digits(row.known))}</p>
        <a class="button" href={href({ name: 'drill', collection: row.id, style: withStyle() })}>{ui.practise}</a>
      {:else}
        <p>{ui.drillsNotCovered}</p>
      {/if}
      {#if row.open < row.total}<a class="button quiet" href={href({ name: 'try', from: row.id, query: '', style: withStyle() })}>{ui.tryAny}</a>{/if}
    </section>
  {/each}

  <section>
    <h2><Title title={uiTitle((s) => s.numbers.title)} /></h2>
    {#if numOverview.unlocked}
      <p>{ui.numbers.answered(digits(numOverview.answered), digits(numOverview.total))}</p>
      <a class="button" href={href({ name: 'drill-numbers' })}>{ui.practise}</a>
    {:else}
      <p class="prepare">{ui.numbers.notCovered} <a href={href({ name: 'lesson', id: numbersLesson.id })}><Title title={lessonTitle(numbersLesson)} inline /></a></p>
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
  .prepare {
    margin-top: 0.75rem;
  }
  .prepare a {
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
    --gloss-size: var(--text-body);
    margin-bottom: 0.25rem;
    font: 700 var(--naskh-verse)/1.7 var(--naskh);
  }
  section p:not(.prepare) {
    color: var(--muted);
  }
  .button {
    margin-top: 0.9rem;
  }
</style>
