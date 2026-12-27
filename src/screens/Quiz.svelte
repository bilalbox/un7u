<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { loadDrillTranslationsMany, loadExplanations, nextLesson, type Explanations } from '../content';
  import type { DrillTranslations, Locale } from '../content/types';
  import Bar from '../components/Bar.svelte';
  import Caveat from '../components/Caveat.svelte';
  import Example from '../components/Example.svelte';
  import Icon from '../components/Icon.svelte';
  import Mixed from '../components/Mixed.svelte';
  import Question from '../components/Question.svelte';
  import Rich from '../components/Rich.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { arrive } from '../lib/focus';
  import { progress } from '../lib/progress.svelte';
  import type { QuestionAttempt } from '../lib/question';
  import { openLessonDrillCount, openPracticeSession, type PracticeSession, type SessionMode } from '../lib/session';
  import { backToArabic, pageLocales, settings, shownLocale, term } from '../lib/display.svelte';
  import { dirOf } from '../lib/text';
  import { digits, gain, percent, ui, wholePercent } from '../ui';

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

  const title = $derived.by(() => {
    switch (mode.kind) {
      case 'lesson':
        return term(mode.lesson.title);
      case 'lesson-drill':
        return term(mode.lesson.title);
      case 'drill':
        return ui.collections[mode.collection];
      case 'free':
        return mode.from === 'found' ? ui.examples : ui.collections[mode.from];
      case 'practice':
        return ui.examples;
      case 'review':
        return ui.reviewTitle;
    }
  });

  const emptyNote = $derived.by(() => {
    switch (mode.kind) {
      case 'drill':
        return ui.drillsLocked;
      case 'lesson-drill':
        return ui.lessonDrillLocked;
      case 'practice':
        return ui.practiseNone;
      default:
        return ui.reviewEmpty;
    }
  });

  const doneNote = $derived.by(() => {
    if (!session) return '';
    switch (mode.kind) {
      case 'drill':
      case 'lesson-drill':
        return ui.drillDone;
      case 'free':
        return ui.tryDone;
      case 'practice':
        return ui.practiceDone;
      case 'review':
        return ui.reviewDone;
      case 'lesson':
        return session.passed ? ui.passed : ui.notPassed;
    }
  });

  const queue = $derived(session?.queue);
  const item = $derived(queue?.current);
  const grown = $derived(session ? session.masteryGrowth(wholePercent, 4) : []);
  const following = $derived(mode.kind === 'lesson' ? nextLesson(mode.lesson.id) : undefined);
  const openDrillCount = $derived(mode.kind === 'lesson' ? openLessonDrillCount(mode.lesson, progress) : 0);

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

  /** Threshold above which a full verse/hadith translation starts collapsed in the quiz result panel. */
  const LONG_TRANSLATION = 280;

  // Derive primitives so immutable `session = session.answer(...)` updates do not
  // recreate the promises below and remount `<Question>` (clearing submitted answers).
  const lessonId = $derived(item?.lesson?.id ?? null);
  const hasPassages = $derived(Boolean(session?.passages.length));
  const localeKey = $derived(pageLocales().join(','));

  /** The wording of the question and why its answer is right, in each language of the page. */
  const texts = $derived.by(() => {
    void textAttempt;
    const wanted = localeKey.split(',') as Locale[];
    return lessonId ? loadExplanations(lessonId, wanted) : Promise.resolve<Explanations>({});
  });

  /** Passage translations in each language of the page, loaded once for sessions with passages. */
  const passageTexts = $derived.by(() => {
    void textAttempt;
    const wanted = localeKey.split(',') as Locale[];
    return hasPassages
      ? loadDrillTranslationsMany(wanted)
      : Promise.resolve<Partial<Record<Locale, DrillTranslations>>>({});
  });

  const questionTexts = $derived(Promise.all([texts, passageTexts]));
</script>

{#if loadError}
  <main class="page">
    <TopBar label={title} done={0} total={1} />
    <h1 tabindex="-1" {@attach arrive}>{title}</h1>
    <p class="note">{ui.loadFailed}</p>
    <button class="button" onclick={open}>{ui.tryAgain}</button>
    <a class="button quiet" href="#home">{ui.home}</a>
  </main>
{:else if session && queue}
  <main class={['page', answered && 'answered']} style:--panel="{panelHeight}px">
    {#if queue.total === 0}
      <TopBar label={title} done={0} total={1} back={session.backPath} />
      <h1 tabindex="-1" {@attach arrive}>{title}</h1>
      <p class="note">{emptyNote}</p>
      <a class="button" href={session.backPath ? `#${session.backPath}` : '#home'}>
        {session.backPath.startsWith('examples') ? ui.backToExamples : session.backPath.startsWith('lesson-') ? ui.backToLesson : ui.home}
      </a>
    {:else if item}
      <TopBar label={title} done={queue.solved} total={queue.total} back={session.backPath} />
      <h1 class="visually-hidden">{title}</h1>
      {#if queue.isRetry}<p class="retry">{ui.retryNote}</p>{/if}
      {#if item.early?.length && !answered}<p class="early">{ui.notCoveredTag}</p>{/if}
      {#await questionTexts then [all, drillAll]}
        {const active = $derived(all[shownLocale()])}
        {#key queue.at}
          <!-- A switch of language changes the question in place: what was picked or typed stays. -->
          <Question {item} wording={active?.content} {onanswer} />
        {/key}

        <!-- Always there, so that what appears in it is announced. -->
        <div aria-live="polite">
          {#if answered}
            {const res = $derived(answered.localize(active?.content).result!)}
            {const passageTranslation = $derived(item.passage ? drillAll[shownLocale()]?.[item.passage.id] : undefined)}
            <section class={['result', res.correct ? 'right' : 'wrong']} bind:this={resultEl} bind:clientHeight={panelHeight}>
              <div class="inner">
                <p class="verdict">
                  <Icon name={res.correct ? 'check' : 'close'} />
                  {res.correct ? ui.right : ui.wrong}
                </p>
                {#if res.solution}<p><b>{ui.answerIs}</b> <bdi dir={dirOf(res.solution)}><Mixed text={res.solution} /></bdi></p>{/if}
                {#if res.note}<Rich text={res.note} />{/if}
                {#if passageTranslation}
                  {#if passageTranslation.length > LONG_TRANSLATION}
                    <details class="translation-more" lang={shownLocale()} dir="ltr">
                      <summary>{ui.fullTranslation}</summary>
                      <p class="translation"><Mixed text={passageTranslation} raw /></p>
                    </details>
                  {:else}
                    <p class="translation" lang={shownLocale()} dir="ltr"><Mixed text={passageTranslation} raw /></p>
                  {/if}
                {/if}
                {#if res.early.length}<Caveat lessons={res.early} />{/if}
                {#if res.why}<div lang={active?.locale}><Rich text={res.why} /></div>{/if}
                <button class="button" bind:this={nextButton} onclick={next}>
                  {queue.isLast ? ui.finish : ui.next}
                </button>
              </div>
            </section>
          {/if}
        </div>
      {:catch}
        <p class="note">{ui.loadFailed}</p>
        <button class="button" onclick={() => textAttempt++}>{ui.tryAgain}</button>
      {/await}
    {:else}
      <div class="end" tabindex="-1" {@attach arrive}>
        <h1 class="visually-hidden">{title}</h1>
        <p class="score">{ui.score(digits(queue.firstTry), digits(queue.total))}</p>
        <p>{ui.scoreLabel}</p>
        <p class="note"><Mixed text={doneNote} /></p>
        {#if grown.length}
          <section class="grown" aria-labelledby="grown-title">
            <h2 id="grown-title">{ui.masteryGrew}</h2>
            <ul>
              {#each grown as { lesson: l, from, to } (l.id)}
                <li>
                  <span class="line"><span class="title" lang="ar" dir="rtl">{term(l.title)}</span> <span><b>{gain(from, to)}</b> {percent(to)}</span></span>
                  <Bar value={to} {from} />
                </li>
              {/each}
            </ul>
          </section>
        {/if}
        {#if mode.kind === 'lesson'}
          {#if session.passed && following}
            <a class="button" href="#lesson-{following.id}"><span><Mixed text={ui.nextLesson(following.title)} /></span></a>
          {/if}
          {#if session.passed && openDrillCount > 0}
            <a class="button quiet" href="#drill-lesson-{mode.lesson.id}">{ui.practiseLesson}</a>
          {/if}
          <button class={['button', session.passed && following && 'quiet']} onclick={restart}>{ui.again}</button>
          {#if !session.passed}<a class="button quiet" href="#lesson-{mode.lesson.id}">{ui.lessonAgain}</a>{/if}
        {:else if mode.kind === 'practice' || mode.kind === 'free'}
          <button class="button" onclick={restart}>{ui.drillAgain}</button>
          {#if session.backPath.startsWith('examples')}<a class="button quiet" href="#{session.backPath}">{ui.backToExamples}</a>{/if}
        {:else if mode.kind === 'drill'}
          <button class="button" onclick={restart}>{ui.drillAgain}</button>
        {:else if mode.kind === 'lesson-drill'}
          <button class="button" onclick={restart}>{ui.drillAgain}</button>
          <a class="button quiet" href="#lesson-{mode.lesson.id}">{ui.backToLesson}</a>
        {/if}
        <a class={['button', mode.kind !== 'review' && 'quiet']} href="#home">{ui.home}</a>
        {#if session.passages.length}
          <h2><Mixed text={ui.readParsing} /></h2>
          {#await passageTexts then drillAll}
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
{/if}

<style>
  .page {
    min-height: 100dvh;
  }
  .answered {
    /* Room to scroll the question above the result panel. */
    padding-bottom: calc(var(--panel) + 1.5rem);
  }
  h1:not(.visually-hidden) {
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
