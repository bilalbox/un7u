<script lang="ts">
  import { onMount } from 'svelte';
  import { UNITS } from '../content';
  import Bar from '../components/Bar.svelte';
  import Mixed from '../components/Mixed.svelte';
  import Icon from '../components/Icon.svelte';
  import ScreenHeader from '../components/ScreenHeader.svelte';
  import Signed from '../components/Signed.svelte';
  import Title from '../components/Title.svelte';
  import { appCurriculum } from '../lib/curriculum';
  import { helpLocale, meaningLocale, settings } from '../lib/display.svelte';
  import { arrive } from '../lib/focus';
  import { progress } from '../lib/progress.svelte';
  import { href } from '../lib/route';
  import { vocabularyOverview } from '../lib/words';
  import { digits, lessonTitle, percent, ui, uiTitle, unitTitle } from '../ui';

  const snap = $derived(progress.snapshot());
  const { lessons } = appCurriculum;

  /** Said on one visit only, to learners in Arabic who began before they could know of it. */
  let tellHelp = $state(
    settings.locale === 'ar' &&
      settings.help === 'none' &&
      !progress.snapshot().hints.has('help-exists') &&
      lessons.some((l) => {
        const lp = progress.snapshot().lessons.get(l.id)!;
        return lp.status !== 'new' || lp.mastery > 0;
      }),
  );
  onMount(() => {
    if (tellHelp || helpLocale()) progress.record({ type: 'hint', hint: 'help-exists' });
  });

  const current = $derived(snap.currentLesson);
  const example = $derived(current.examples[0]!);
  const due = $derived(snap.dueKeys.length);
  const vocab = $derived(vocabularyOverview(meaningLocale(), snap.lessons, snap.words));
  const units = Object.keys(UNITS).map((n) => ({
    n: Number(n),
    lessons: lessons.filter((l) => l.unit === Number(n)),
  }));
  const doneIn = (list: typeof lessons) => list.filter((l) => snap.lessons.get(l.id)!.done).length;
</script>

<main class="page">
  <ScreenHeader gap="none" align="start">
    <div class="brand">
      <div class="heading">
        <h1 lang="ar" dir="rtl" tabindex="-1" {@attach arrive}>
          {ui.appName} <span class="rest">{ui.appRest}</span>
        </h1>
        {#if ui.appGloss}<span class="gloss" dir="ltr">{ui.appGloss}</span>{/if}
      </div>
      {#if !helpLocale()}<p class="tagline"><Mixed text={ui.appLine} /></p>{/if}
    </div>
    {#snippet trailing()}
      <a class="settings" href={href({ name: 'options' })} aria-label={ui.settings}><Icon name="settings" /></a>
    {/snippet}
  </ScreenHeader>
  <!-- Below the header, not in it, where the header stays in view: it would take too much of the screen. -->
  {#if helpLocale()}<p class="line-below"><Mixed text={ui.appLine} /></p>{/if}

  {#if tellHelp}
    <aside class="tip">
      <p>{ui.helpExists}</p>
      <a class="button quiet" href={href({ name: 'options' })}>{ui.helpChoose}</a>
      <button class="dismiss" onclick={() => (tellHelp = false)}>{ui.dismiss}</button>
    </aside>
  {/if}

  <section class="now" aria-labelledby="now-title">
    <p class="sample" lang="ar" dir="rtl" aria-hidden="true">
      {#each example.words as w}<Signed word={w} />{' '}{/each}
    </p>
    <p class="count">{ui.lessonOf(digits(appCurriculum.lessonNumber(current.id)), digits(lessons.length))}</p>
    <h2 id="now-title"><Title title={lessonTitle(current)} /></h2>
    <a class="button" href={href({ name: 'lesson', id: current.id })}>{snap.lessons.get(current.id)?.step ? ui.resume : ui.start}</a>
    {#if due > 0}
      <a class="button quiet" href={href({ name: 'review' })}>{ui.reviewDue(digits(due))}</a>
    {/if}
  </section>

  <a class="drills" href={href({ name: 'drills' })}>
    <span>
      <b><Title title={uiTitle((s) => s.drills)} /></b>
      <span class="drills-line"><Mixed text={ui.drillsLine} /></span>
    </span>
    <span class="sample-small" aria-hidden="true">أَعْرِبْ</span>
  </a>

  <a class="drills" href={href({ name: 'examples', query: '' })}>
    <span>
      <b><Title title={uiTitle((s) => s.examples)} /></b>
      <span class="drills-line"><Mixed text={ui.examplesLine} /></span>
    </span>
    <Icon name="search" />
  </a>

  {#if vocab.available}
    <a class="drills" href={href({ name: 'words' })}>
      <span>
        <b><Title title={uiTitle((s) => s.vocab)} /></b>
        <span class="drills-line"><Mixed text={vocab.counts.missed > 0 ? ui.vocabMissedNote(digits(vocab.counts.missed)) : ui.vocabLine} /></span>
      </span>
      <span class="sample-small" aria-hidden="true">كَلِمَات</span>
    </a>
  {/if}

  {const overall = $derived(snap.overallMastery)}
  <section class="mastery" aria-labelledby="mastery-title">
    <div class="line">
      <h2 id="mastery-title"><Title title={uiTitle((s) => s.mastery)} /></h2>
      <span>{percent(overall)}</span>
    </div>
    <Bar value={overall} />
    <p><Mixed text={ui.masteryNote} /></p>
  </section>

  {#each units as unit}
    {const share = $derived(snap.unitMastery.get(unit.n) ?? 0)}
    <details open={unit.n === current.unit}>
      <summary>
        <div class="line">
          <h2><Title title={unitTitle(unit.n)} /></h2>
          <span>{ui.score(digits(doneIn(unit.lessons)), digits(unit.lessons.length))}</span>
        </div>
        <div class="meter"><Bar value={share} /><span class="percent">{percent(share)}</span></div>
      </summary>
      <ol>
        {#each unit.lessons as lesson}
          {const lp = $derived(snap.lessons.get(lesson.id)!)}
          {const status = $derived(lp.status)}
          {const mastery = $derived(lp.mastery)}
          <li>
            <a href={href({ name: 'lesson', id: lesson.id })}>
              <span class="n">{digits(appCurriculum.lessonNumber(lesson.id))}</span>
              <span class="about">
                <span class="title"><Title title={lessonTitle(lesson)} /></span>
                {#if mastery > 0}<span class="meter"><Bar value={mastery} /><span class="percent">{percent(mastery)}</span></span>{/if}
              </span>
              <span class={['status', status]}>
                {#if status === 'done' || status === 'mastered'}<Icon name="check" />{/if}
                <span class="visually-hidden">{ui.status[status]}</span>
              </span>
            </a>
          </li>
        {/each}
      </ol>
    </details>
  {/each}
</main>

<style>
  .brand {
    min-width: 0;
    padding-inline-end: 0.5rem;
  }
  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 0.5rem;
    row-gap: 0.125rem;
    margin-bottom: 0.375rem;
  }
  h1 {
    font: 700 var(--naskh-sentence)/1.5 var(--naskh);
  }
  .rest {
    font-size: var(--naskh-item);
    font-weight: 400;
    color: var(--muted);
  }
  .gloss {
    font: 400 var(--text-micro)/1.35 var(--sans);
    color: var(--muted);
  }
  :global(header.none button) {
    margin-inline-start: auto;
    margin-top: 0.4rem;
  }
  .tagline,
  .line-below {
    color: var(--muted);
    font-size: var(--text-small);
  }
  /*
   * On a phone these lines are about as wide as the screen, and which of them wrap can
   * change when the web fonts arrive. With room kept for two lines nothing below moves.
   */
  @media (max-width: 27rem) {
    :global(:root[dir='ltr']) :is(.tagline, .line-below, .drills-line) {
      min-height: 2lh;
    }
  }
  .settings {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-inline-end: -0.6rem;
    margin-top: 0.4rem;
  }

  .now {
    margin: 1rem 0 2rem;
  }
  .sample {
    font: 400 clamp(2.5rem, 13vw, 4rem) / 1.9 var(--naskh);
    word-spacing: 0.12em;
  }
  .count {
    margin-top: 0.75rem;
    color: var(--muted);
    font-size: var(--text-small);
  }
  .now h2 {
    font-size: var(--text-title);
    font-weight: 600;
    margin-bottom: 1rem;
  }
  .button + .button {
    margin-top: 0.625rem;
  }

  .drills {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 0.625rem;
    padding: 1rem 1.25rem;
    border-radius: 0.75rem;
    background: var(--tint);
    font-size: var(--text-small);
  }
  .drills b {
    display: block;
    font-size: var(--text-lead);
  }
  .drills-line {
    display: block;
  }
  .sample-small {
    font: 700 var(--naskh-verse)/1.5 var(--naskh);
  }

  .mastery {
    margin: 2rem 0 1.5rem;
  }
  .mastery h2 {
    font-size: var(--text-lead);
    font-weight: 600;
  }
  .mastery .line span {
    font-size: var(--text-title);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .mastery .line {
    margin-bottom: 0.375rem;
  }
  .mastery p {
    margin-top: 0.625rem;
    color: var(--muted);
    font-size: var(--text-small);
    line-height: 1.6;
  }
  .line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }
  .line > span {
    flex: none;
  }
  .meter {
    display: grid;
    grid-template-columns: 1fr 2.75rem;
    align-items: center;
    gap: 0.75rem;
  }
  .percent {
    color: var(--muted);
    font-size: var(--text-small);
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
    text-align: end;
  }

  details {
    border-top: 1px solid var(--line);
  }
  details:last-of-type {
    border-bottom: 1px solid var(--line);
  }
  summary {
    display: block;
    padding: 0.85rem 0;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary h2 {
    font-size: var(--text-lead);
    font-weight: 600;
  }
  summary .line span {
    color: var(--muted);
    font-size: var(--text-small);
    font-variant-numeric: tabular-nums;
  }
  ol {
    padding-bottom: 0.75rem;
  }
  li a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 3.25rem;
  }
  .n {
    width: 1.75rem;
    color: var(--muted);
    font-size: var(--text-body);
    font-variant-numeric: tabular-nums;
  }
  .about {
    flex: 1;
    padding-block: 0.25rem;
  }
  .title {
    --studied-size: 1em;
    display: block;
    font: 400 var(--naskh-item)/1.7 var(--naskh);
  }
  .status {
    display: grid;
    place-items: center;
    width: 1.625rem;
    height: 1.625rem;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1.5px var(--control);
  }
  @media (forced-colors: active) {
    .status {
      border: 1px solid;
    }
  }
  .status :global(svg) {
    width: 1rem;
    height: 1rem;
  }
  .started {
    background: linear-gradient(to left, var(--ink) 50%, transparent 50%);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .done {
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .mastered {
    background: var(--ink);
    color: var(--on-ink);
    box-shadow: none;
  }
</style>
