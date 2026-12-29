<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { loadExplanations } from '../content';
  import type { Lesson } from '../content/types';
  import Example from '../components/Example.svelte';
  import Loading from '../components/Loading.svelte';
  import Mixed from '../components/Mixed.svelte';
  import NumberComposer from '../components/NumberComposer.svelte';
  import ReportAbout from '../components/ReportAbout.svelte';
  import Rich from '../components/Rich.svelte';
  import Summary from '../components/Summary.svelte';
  import Title from '../components/Title.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { backToArabic, helpLocale, meaningLocale, pageLocales, settings, shownLocale, term } from '../lib/display.svelte';
  import { arrive } from '../lib/focus';
  import { createLessonStudy, type LessonStudy } from '../lib/lesson';
  import { progress } from '../lib/progress.svelte';
  import { HOME_ROUTE, href } from '../lib/route';
  import { go } from '../lib/router.svelte';
  import { cardTitle, digits, lessonTitle, ui, uiTitle } from '../ui';
  import WarmUp from './WarmUp.svelte';

  let { lesson }: { lesson: Lesson } = $props();
  let attempt = $state(0);
  const explanation = $derived.by(() => {
    void attempt;
    // Arabic too, for the titles of its cards.
    return loadExplanations(lesson.id, ['ar', ...pageLocales()]);
  });

  let study = $state.raw<LessonStudy>(
    untrack(() =>
      createLessonStudy(lesson, {
        progress,
        meaningLocale: meaningLocale(),
        hasHelpLocale: helpLocale() !== null,
        onStep: backToArabic,
      }),
    ),
  );
  let area = $state<HTMLElement>();

  onMount(() => {
    study.acknowledgeHelpHint();
  });

  function start() {
    const wasStudying = study.phase === 'studying';
    study = study.start();
    window.scrollTo(0, 0);
    if (wasStudying && study.phase === 'studying') area?.focus({ preventScroll: true });
  }

  async function finishWarmUp() {
    study = study.finishWarmUp();
    window.scrollTo(0, 0);
    // The lesson is drawn again first, so that its step can take the focus.
    await tick();
    area?.focus({ preventScroll: true });
  }

  function next(total: number) {
    study = study.next(total);
    window.scrollTo(0, 0);
    area?.focus({ preventScroll: true });
  }

  function back() {
    study = study.back();
    window.scrollTo(0, 0);
    area?.focus({ preventScroll: true });
  }
</script>

{#if study.phase === 'warmup' && study.warmUpLocale}
  <WarmUp words={study.warmUpWords} locale={study.warmUpLocale} ondone={finishWarmUp} />
{:else}
{#await explanation}
  <main class="page">
    <TopBar done={0} total={1} />
    <div class="step">
      <h1 class={[study.step > 0 && 'visually-hidden']}><Title title={lessonTitle(lesson)} /></h1>
      <Loading />
    </div>
  </main>
{:then texts}
  {const stepView = $derived(study.view(texts[shownLocale()]!, settings.terms))}
  {const current = $derived(stepView.current)}
  {const example = $derived(current.kind === 'example' ? ` ${current.example.id}` : '')}

  <ReportAbout about={`step ${stepView.at + 1} of ${stepView.total}, ${current.kind}${example}`} />
  <main class="page">
    <TopBar done={stepView.at + 1} total={stepView.total} />

    {#if study.showHelpHint}<p class="tip">{ui.helpHint(helpLocale()?.toUpperCase() ?? '')}</p>{/if}

    <div class="step" bind:this={area} tabindex="-1" {@attach arrive}>
      {#if !stepView.isFirst}<h1 class="visually-hidden"><Title title={lessonTitle(lesson)} /></h1>{/if}
      {#key stepView.at}
        {#if current.kind === 'intro'}
          <h1><Title title={lessonTitle(lesson)} /></h1>
          <div class="goal" lang={stepView.locale}><Rich text={current.goal} /></div>
          {#if current.warmUpWordCount > 0}<p class="words">{ui.wordsFirst(digits(current.warmUpWordCount))}</p>{/if}
        {:else if current.kind === 'card'}
          <h2><Title title={cardTitle(texts.ar!.content.cards[current.index - 1]!.title, current.title)} /></h2>
          <div lang={stepView.locale}>
            <Rich text={current.body} />
          </div>
        {:else if current.kind === 'example'}
          <h2 class="small">{ui.exampleOf(digits(current.index), digits(current.total))}</h2>
          {#if current.notice}<div class="notice" lang={stepView.locale}><Rich text={current.notice} /></div>{/if}
          <Example
            example={current.example}
            glosses={current.glosses}
            translation={current.translation}
            glossary={stepView.glossary}
            known={current.known}
            glossLang={stepView.locale}
            closed={current.closed}
            explain={current.explain}
          />
        {:else if current.kind === 'composer'}
          <NumberComposer />
        {:else if current.kind === 'summary'}
          <h2><Title title={uiTitle((s) => s.summary)} /></h2>
          <Summary blocks={current.blocks} dir={current.dir} />
        {:else}
          <h2><Title title={uiTitle((s) => (current.source ? s.matnOf(current.source) : s.matn))} /></h2>
          <blockquote lang="ar" dir="rtl">{current.text}</blockquote>
          {#if current.translation}
            <div class="matn-meaning" lang={stepView.locale}>
              <Rich text={current.translation} />
              {#if current.note}<div class="matn-note"><Rich text={current.note} /></div>{/if}
            </div>
          {/if}
          {#if current.showKufanTermNote}
            <p class="test-out"><Mixed text={ui.matnTerm} raw /></p>
          {/if}
        {/if}
        {#if stepView.showGlossary && stepView.glossary}
          <details lang={stepView.locale} dir="ltr">
            <summary><Title title={uiTitle((s) => s.lessonTerms)} /></summary>
            <dl>
              {#each Object.entries(stepView.glossary) as [name, meaning] (name)}
                <dt lang="ar" dir="rtl">{term(name)}</dt>
                <dd><Mixed text={meaning} /></dd>
              {/each}
            </dl>
          </details>
        {/if}
      {/key}
    </div>

    <nav class="sticky-nav">
      {#if stepView.isLast}
        <button class="button" onclick={() => go(study.quizRoute)}>{ui.startQuiz}</button>
      {:else}
        <button class="button" onclick={() => (stepView.isFirst ? start() : next(stepView.total))}>
          {stepView.isFirst ? ui.start : ui.next}
        </button>
      {/if}
      {#if stepView.isFirst}
        {#if study.canDrillLesson}
          <a class="button quiet" href={href(study.drillRoute)}>{ui.practiseLesson}</a>
        {/if}
        <button class="button quiet" onclick={() => go(study.quizRoute)}>{ui.testOut}</button>
        <p class="test-out">{ui.testOutNote}</p>
      {:else}
        <div class="more">
          <button onclick={back}>{ui.back}</button>
          {#if !stepView.isLast}<button onclick={() => go(study.quizRoute)}>{ui.toQuiz}</button>{/if}
        </div>
      {/if}
    </nav>
  </main>
{:catch}
  <main class="page">
    <TopBar done={0} total={1} />
    <h1 class="visually-hidden" tabindex="-1" {@attach arrive}><Title title={lessonTitle(lesson)} /></h1>
    <p class="note">{ui.loadFailed}</p>
    <button class="button" onclick={() => attempt++}>{ui.tryAgain}</button>
    <a class="button quiet" href={href(HOME_ROUTE)}>{ui.home}</a>
  </main>
{/await}
{/if}

<style>
  .page {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    padding-bottom: calc(0.75rem + env(safe-area-inset-bottom));
  }
  .step {
    flex: 1;
    font-size: var(--text-lead);
    line-height: var(--leading-lesson);
    outline: none;
  }
  h1:not(.visually-hidden) {
    --gloss-size: var(--text-title);
    --studied-size: 1em;
    margin-top: 12vh;
    font: 700 var(--naskh-display)/1.7 var(--naskh);
  }
  .goal {
    margin-top: 0.75rem;
    color: var(--muted);
    font-size: var(--text-lead);
  }
  .words {
    margin-top: 0.75rem;
    font-size: var(--text-body);
  }
  h2 {
    --gloss-size: var(--text-lead);
    font-size: var(--text-title);
    font-weight: 600;
    margin-bottom: 0.75rem;
  }
  .notice {
    margin-top: 0.5rem;
    font-size: var(--text-lead);
    font-weight: 600;
  }
  details {
    margin-top: 1rem;
    border-top: 1px solid var(--control);
    font-size: var(--text-body);
  }
  summary {
    padding-block: 0.5rem;
    cursor: pointer;
    font-weight: 600;
  }
  dl {
    display: grid;
    grid-template-columns: fit-content(38%) 1fr;
    gap: 0.75rem 1rem;
    line-height: 1.55;
  }
  dt {
    font: 700 var(--naskh-term)/1.5 var(--naskh);
  }
  dd {
    margin: 0;
  }
  h2.small {
    font-size: var(--text-body);
    font-weight: 400;
    color: var(--muted);
    margin: 0;
  }
  blockquote {
    margin: 0;
    font: 400 var(--naskh-verse)/2.15 var(--naskh);
  }
  .matn-meaning {
    margin-top: 1rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
    font-size: var(--text-body);
    line-height: var(--leading);
  }
  .matn-note {
    margin-top: 1rem;
    padding: 0.75rem 1rem;
    border-radius: 0.75rem;
    background: var(--tint);
    font-size: var(--text-body);
    line-height: 1.7;
  }
  nav {
    position: sticky;
    bottom: 0;
    z-index: 2;
    padding-top: 1rem;
    background: var(--ground);
  }
  @media (max-height: 30rem) {
    nav {
      position: static;
    }
  }
  .more {
    display: flex;
    justify-content: space-between;
    min-height: 3rem;
    color: var(--muted);
  }
  .more button {
    min-height: 3rem;
    padding-inline: 0.25rem;
  }
  .button.quiet {
    margin-top: 0.625rem;
  }
  .note {
    margin: 0.75rem 0 1.75rem;
    color: var(--muted);
  }
  .test-out {
    padding: 0.5rem 0;
    color: var(--muted);
    font-size: var(--text-small);
    text-align: center;
    margin-inline: auto;
  }
</style>
