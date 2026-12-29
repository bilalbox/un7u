<script lang="ts">
  import { tick, untrack } from 'svelte';
  import Bar from '../components/Bar.svelte';
  import Caveat from '../components/Caveat.svelte';
  import DrillStyleBar from '../components/DrillStyleBar.svelte';
  import Example from '../components/Example.svelte';
  import Icon from '../components/Icon.svelte';
  import Loading from '../components/Loading.svelte';
  import Mixed from '../components/Mixed.svelte';
  import Question from '../components/Question.svelte';
  import ReportAbout from '../components/ReportAbout.svelte';
  import Rich from '../components/Rich.svelte';
  import Title from '../components/Title.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { Lesson } from '../content/types';
  import { backToArabic, pageLocales, settings, shownLocale } from '../lib/display.svelte';
  import { arrive } from '../lib/focus';
  import { progress } from '../lib/progress.svelte';
  import type { QuestionAttempt } from '../lib/question';
  import { HOME_ROUTE, href } from '../lib/route';
  import { go } from '../lib/router.svelte';
  import {
    openPracticeSession,
    sessionTitleOf,
    type PracticeSession,
    type SessionMode,
    type SessionTitle,
  } from '../lib/session';
  import { dirOf } from '../lib/text';
  import { digits, gain, lessonTitle, percent, titleIn, ui, uiTitle, wholePercent, type TitlePair } from '../ui';

  let { mode }: { mode: SessionMode } = $props();

  const deps = () => ({
    progress,
    harakat: settings.harakat,
    locales: pageLocales(),
    onStep: backToArabic,
  });

  let session = $state.raw<PracticeSession | null>(null);
  let answered = $state.raw<QuestionAttempt | null>(null);
  let loadError = $state(false);
  let textAttempt = $state(0);
  let nextButton = $state<HTMLButtonElement>();
  let resultEl = $state<HTMLElement>();
  let panelHeight = $state(0);

  let runId = 0;
  function open() {
    const id = ++runId;
    loadError = false;
    session = null;
    answered = null;
    openPracticeSession(mode, deps())
      .then((s) => {
        if (id === runId) session = s;
      })
      .catch(() => {
        if (id === runId) loadError = true;
      });
  }
  untrack(open);

  function renderTitle(t: SessionTitle): TitlePair {
    switch (t.kind) {
      case 'lesson':
        return lessonTitle(t.lesson);
      case 'collection':
        return uiTitle((s) => s.collections[t.collection]);
      case 'examples':
        return uiTitle((s) => s.examples);
      case 'review':
        return uiTitle((s) => s.reviewTitle);
    }
  }

  function nextLessonTitle(lesson: Lesson): TitlePair {
    return uiTitle((s, locale) => s.nextLesson(titleIn(lessonTitle(lesson), locale)));
  }

  const title = $derived(renderTitle(session ? session.presentation.title : sessionTitleOf(mode)));
  const queue = $derived(session?.queue);
  const item = $derived(queue?.current);
  const grown = $derived(session ? session.masteryGrowth(wholePercent, 4) : []);

  const about = $derived.by(() => {
    if (!item) return null;
    const { key, question } = item;
    const name = key.endsWith(question.id) ? key : `${key} ${question.id}`;
    const verdict = answered ? (answered.result?.correct ? ' answered right' : ' answered wrong') : '';
    return `${name} ${question.type}${verdict}`;
  });

  const stepContent = $derived.by(() => {
    void textAttempt;
    return session ? session.loadStepContent(pageLocales()) : null;
  });

  const passageTranslations = $derived.by(() => {
    void textAttempt;
    return session ? session.loadPassageTranslations(pageLocales()) : null;
  });

  async function onanswer(attempt: QuestionAttempt) {
    if (!session || !attempt.result) return;
    answered = attempt;
    session = session.answer(attempt.result.correct);
    await tick();
    const fixed = resultEl ? getComputedStyle(resultEl).position === 'fixed' : true;
    nextButton?.focus({ preventScroll: fixed });
  }

  function next() {
    if (!session) return;
    answered = null;
    session = session.advance();
    window.scrollTo(0, 0);
  }

  async function restart() {
    if (!session) return;
    answered = null;
    try {
      session = await session.restart();
    } catch {
      loadError = true;
    }
  }
</script>

{#if loadError}
  <main class="page">
    <TopBar done={0} total={1} />
    <h1 tabindex="-1" {@attach arrive}><Title {title} /></h1>
    <p class="note">{ui.loadFailed}</p>
    <button class="button" onclick={open}>{ui.tryAgain}</button>
    <a class="button quiet" href={href(HOME_ROUTE)}>{ui.home}</a>
  </main>
{:else if session && queue}
  {const uiMeta = $derived(session.presentation)}
  <main class={['page', answered && 'answered']} style:--panel="{answered ? panelHeight : 0}px">
    {#if queue.total === 0}
      <TopBar done={0} total={1} back={uiMeta.backRoute} />
      <h1 tabindex="-1" {@attach arrive}><Title {title} /></h1>
      <p class="note">{ui[uiMeta.emptyKey]}</p>
      <a class="button" href={href(uiMeta.backRoute)}>{ui[uiMeta.backLabelKey]}</a>
    {:else if item && stepContent}
      <TopBar done={queue.solved} total={queue.total} back={uiMeta.backRoute} />
      <h1 class="visually-hidden"><Title {title} /></h1>
      {#if mode.kind === 'lesson-drill' && !answered}
        <DrillStyleBar
          value="mixed"
          onselect={(next) => {
            if (next !== 'mixed') go({ name: 'lesson-drill', id: mode.lesson.id, style: next });
          }}
        />
      {/if}
      {#if queue.isRetry}<p class="retry">{ui.retryNote}</p>{/if}
      {#if item.early?.length && !answered}<p class="early">{ui.notCoveredTag}</p>{/if}
      {#await stepContent}
        <Loading />
      {:then step}
        <ReportAbout {about} clearance={answered ? panelHeight : 0} />
        {const active = $derived(step.explanations[shownLocale()])}
        {#key queue.at}
          <!-- A switch of language changes the question in place: what was picked or typed stays. -->
          <Question {item} wording={active?.content} {onanswer} />
        {/key}

        <!-- Always there, so that what appears in it is announced. -->
        <div aria-live="polite">
          {#if answered}
            {const loc = $derived(session.localizeAnswer(answered, step, shownLocale()))}
            {#if loc}
              {const res = $derived(loc.result)}
              <section class={['result', res.correct ? 'right' : 'wrong']} bind:this={resultEl} bind:clientHeight={panelHeight}>
                <div class="inner">
                  <p class="verdict">
                    <Icon name={res.correct ? 'check' : 'close'} />
                    {res.correct ? ui.right : ui.wrong}
                  </p>
                  {#if res.solution}<p><b>{ui.answerIs}</b> <bdi dir={dirOf(res.solution)}><Mixed text={res.solution} /></bdi></p>{/if}
                  {#if res.note}<Rich text={res.note} />{/if}
                  {#if loc.passageTranslation}
                    {#if loc.collapseTranslation}
                      <details class="translation-more" lang={shownLocale()} dir="ltr">
                        <summary>{ui.fullTranslation}</summary>
                        <p class="translation"><Mixed text={loc.passageTranslation} raw /></p>
                      </details>
                    {:else}
                      <p class="translation" lang={shownLocale()} dir="ltr"><Mixed text={loc.passageTranslation} raw /></p>
                    {/if}
                  {/if}
                  {#if res.early.length}<Caveat lessons={res.early} />{/if}
                  {#if res.why}<div lang={loc.whyLocale}><Rich text={res.why} /></div>{/if}
                  <button class="button" bind:this={nextButton} onclick={next}>
                    {queue.isLast ? ui.finish : ui.next}
                  </button>
                </div>
              </section>
            {/if}
          {/if}
        </div>
      {:catch}
        <p class="note">{ui.loadFailed}</p>
        <button class="button" onclick={() => textAttempt++}>{ui.tryAgain}</button>
      {/await}
    {:else}
      <div class="end" tabindex="-1" {@attach arrive}>
        <h1 class="visually-hidden"><Title {title} /></h1>
        <p class="score">{ui.score(digits(queue.firstTry), digits(queue.total))}</p>
        <p>{ui.scoreLabel}</p>
        <p class="note"><Mixed text={ui[uiMeta.doneKey]} /></p>
        {#if grown.length}
          <section class="grown" aria-labelledby="grown-title">
            <h2 id="grown-title"><Title title={uiTitle((s) => s.masteryGrew)} /></h2>
            <ul>
              {#each grown as { lesson: l, from, to } (l.id)}
                <li>
                  <span class="line"><span class="title"><Title title={lessonTitle(l)} /></span> <span><b>{gain(from, to)}</b> {percent(to)}</span></span>
                  <Bar value={to} {from} />
                </li>
              {/each}
            </ul>
          </section>
        {/if}
        {#each uiMeta.endActions as action}
          {#if action.kind === 'restart'}
            <button class={['button', !action.primary && 'quiet']} onclick={restart}>{ui[action.labelKey]}</button>
          {:else if action.kind === 'next-lesson'}
            <a class={['button', !action.primary && 'quiet']} href={href(action.route)}><Title title={nextLessonTitle(action.lesson)} /></a>
          {:else if action.kind === 'practise-lesson'}
            <a class={['button', !action.primary && 'quiet']} href={href(action.route)}>{ui.practiseLesson}</a>
          {:else if action.kind === 'lesson-again'}
            <a class={['button', !action.primary && 'quiet']} href={href(action.route)}>{ui.lessonAgain}</a>
          {:else if action.kind === 'back-to-examples'}
            <a class={['button', !action.primary && 'quiet']} href={href(action.route)}>{ui.backToExamples}</a>
          {:else if action.kind === 'back-to-lesson'}
            <a class={['button', !action.primary && 'quiet']} href={href(action.route)}>{ui.backToLesson}</a>
          {:else}
            <a class={['button', !action.primary && 'quiet']} href={href(action.route)}>{ui.home}</a>
          {/if}
        {/each}
        {#if session.passages.length && passageTranslations}
          <h2><Title title={uiTitle((s) => s.readParsing)} /></h2>
          {#await passageTranslations then drillAll}
            {#each session.passages as passage}
              <details>
                <summary lang="ar" dir="rtl">{passage.words.map((w) => w.text).join(' ')}</summary>
                <Example
                  example={passage}
                  translation={drillAll[shownLocale()]?.[passage.id]}
                  glossLang={shownLocale()}
                  missing={passage.words.map((w) => progress.missingFor(w))}
                />
              </details>
            {/each}
          {/await}
        {/if}
      </div>
    {/if}
  </main>
{:else}
  <main class="page">
    <TopBar done={0} total={1} />
    <h1 class="visually-hidden"><Title {title} /></h1>
    <Loading />
  </main>
{/if}

<style>
  .page {
    min-height: 100dvh;
  }
  /*
   * The report link below makes the room to scroll past the result panel, so the screen gives that
   * height back: a short question does not get longer when answered.
   */
  .answered {
    min-height: calc(100dvh - var(--panel));
    padding-bottom: 1.5rem;
  }
  h1:not(.visually-hidden) {
    --gloss-size: var(--text-lead);
    --studied-size: 1em;
    font: 700 var(--naskh-sentence)/1.7 var(--naskh);
  }
  .note {
    margin: 0.75rem 0 1.75rem;
    color: var(--muted);
  }
  .retry {
    color: var(--muted);
    font-size: var(--text-small);
  }

  .early {
    width: fit-content;
    margin-bottom: 0.75rem;
    padding: 0.1rem 0.8rem;
    border-radius: 1rem;
    background: var(--tint);
    font-size: var(--text-small);
  }

  .result {
    position: fixed;
    inset: auto 0 0;
    background: var(--tone-tint);
    border-top: 3px solid var(--tone);
    max-height: 70dvh;
    overflow: auto;
    animation: rise 0.18s ease-out;
  }
  .result.right {
    --tone: var(--right);
    --tone-tint: var(--right-tint);
  }
  .result.wrong {
    --tone: var(--wrong);
    --tone-tint: var(--wrong-tint);
  }
  .inner {
    max-width: 38rem;
    margin-inline: auto;
    padding: 1rem var(--gutter) calc(1rem + env(safe-area-inset-bottom));
  }
  .verdict {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--tone);
    font-size: var(--text-lead);
    font-weight: 600;
  }
  .result .button {
    margin-top: 1rem;
  }
  .result .translation {
    margin-top: 0.625rem;
    line-height: 1.55;
  }
  .result .translation-more {
    margin-top: 0.5rem;
  }
  .result .translation-more summary {
    padding-block: 0.75rem;
    font: 600 var(--text-small)/1.5 var(--sans);
    cursor: pointer;
  }
  .result .translation-more .translation {
    margin-top: 0.25rem;
  }
  @media (max-height: 30rem) {
    .answered {
      min-height: 100dvh;
      padding-bottom: 0;
    }
    .result {
      position: static;
      max-height: none;
      overflow: visible;
      margin: 1.25rem calc(-1 * var(--gutter)) 0;
    }
  }
  @keyframes rise {
    from {
      transform: translateY(1rem);
      opacity: 0;
    }
  }

  .end {
    padding-top: 14vh;
  }
  .score {
    font: 700 var(--naskh-display)/1.6 var(--naskh);
    font-variant-numeric: tabular-nums;
  }
  .end h2 {
    margin: 2rem 0 0.5rem;
    font-size: var(--text-lead);
    font-weight: 600;
  }
  .grown {
    margin-bottom: 1.75rem;
  }
  .end .grown h2 {
    margin-top: 0;
  }
  .grown li + li {
    margin-top: 0.5rem;
  }
  .line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    font-variant-numeric: tabular-nums;
  }
  .line b {
    margin-inline-end: 0.5rem;
    color: var(--right);
  }
  .title {
    --studied-size: 1em;
    padding-bottom: 0.25rem;
    font: 400 var(--naskh-item)/1.7 var(--naskh);
  }

  .end details {
    border-top: 1px solid var(--line);
  }
  .end summary {
    padding: 0.35rem 0;
    font: 400 var(--naskh-item)/1.9 var(--naskh);
    cursor: pointer;
  }
  .button + .button {
    margin-top: 0.625rem;
  }
</style>
