<script lang="ts">
  /**
   * Minimal flow-state screen for rapid-fire whole-passage i'rab drills (`tape` and `audit`).
   * Thin adapter over `src/lib/passage-drill.ts` keeping `Quiz.svelte` focused on retry-queue items.
   */
  import { untrack } from 'svelte';
  import DrillStyleBar from '../components/DrillStyleBar.svelte';
  import FormulaTape from '../components/FormulaTape.svelte';
  import Mixed from '../components/Mixed.svelte';
  import ReportAbout from '../components/ReportAbout.svelte';
  import SpotError from '../components/SpotError.svelte';
  import Title from '../components/Title.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { Collection, Lesson } from '../content/types';
  import { backToArabic, settings } from '../lib/display.svelte';
  import { arrive } from '../lib/focus';
  import type { Fade } from '../lib/irab';
  import {
    createPassageDrillSession,
    passageScore,
    type AuditAttempt,
    type PassageAttempt,
    type PassageDrillSession,
    type PassageDrillStyle,
    type TapeAttempt,
  } from '../lib/passage-drill';
  import { progress } from '../lib/progress.svelte';
  import { HOME_ROUTE, href, type DrillStyle, type Route } from '../lib/route';
  import { go } from '../lib/router.svelte';
  import { digits, joinTitles, lessonTitle, ui, uiTitle } from '../ui';

  let {
    style,
    collection,
    lesson,
    free = false,
  }: {
    style: PassageDrillStyle;
    collection?: Collection;
    lesson?: Lesson;
    free?: boolean;
  } = $props();

  const buildSession = () =>
    createPassageDrillSession({
      style,
      collection,
      lessonId: lesson?.id,
      free,
      harakat: settings.harakat,
      progress,
      onStep: backToArabic,
    });

  let session = $state.raw<PassageDrillSession>(untrack(buildSession));
  let attempt = $state.raw<PassageAttempt | null>(untrack(() => session.attempt));
  let fadeOverride = $state<Fade | null>(null);

  const activeFade = $derived<Fade>(fadeOverride ?? session.queue.current?.fade ?? 0);
  const score = $derived(passageScore(session));
  const shownAttempt = $derived(attempt ? attempt.withFade(activeFade) : null);
  const backRoute = $derived<Route>(lesson ? { name: 'lesson', id: lesson.id } : { name: 'drills' });
  const backLabel = $derived(lesson ? ui.backToLesson : ui.passageDrill.backToDrills);
  const title = $derived(
    joinTitles(
      lesson ? lessonTitle(lesson) : uiTitle((s) => s.collections[collection!]),
      uiTitle((s) => s.drillStyles[style]),
    ),
  );

  function switchLessonStyle(next: DrillStyle) {
    if (!lesson || next === style) return;
    go({ name: 'lesson-drill', id: lesson.id, style: next === 'mixed' ? undefined : next });
  }

  function onTapePick(next: TapeAttempt) {
    attempt = next;
    if (next.finished) {
      session = session.commit(next);
    }
  }

  function onTapeInspect(next: TapeAttempt) {
    attempt = next;
  }

  function onAuditUpdate(next: AuditAttempt) {
    attempt = next;
    if (next.resolved) {
      session = session.commit(next);
    }
  }

  function nextPassage() {
    session = session.advance();
    attempt = session.attempt;
    window.scrollTo(0, 0);
  }

  function restart() {
    session = session.restart();
    attempt = session.attempt;
    window.scrollTo(0, 0);
  }

  function cycleFade() {
    fadeOverride = ((activeFade + 1) % 3) as Fade;
  }
</script>

<main class="page drill-page">
  {#if session.queue.total === 0}
    <TopBar done={0} total={1} back={backRoute} />
    <h1 tabindex="-1" {@attach arrive}><Title {title} /></h1>
    <p class="note">{lesson ? ui.lessonDrillNotCovered : ui.drillsNotCovered}</p>
    <a class="button" href={href(backRoute)}>{backLabel}</a>
  {:else if !session.queue.done && shownAttempt}
    <ReportAbout about={`drill/${shownAttempt.passage.id} ${style}`} />
    <TopBar
      done={session.queue.solved}
      total={session.queue.total}
      back={backRoute}
    >
      {#snippet trailing()}
        <div class="right-meta">
          {#if score.asked > 0}
            <span class="credit" aria-label={ui.scoreLabel}><bdi dir="ltr">+{digits(score.clean)}</bdi></span>
          {/if}
          <button
            type="button"
            class="fade-btn"
            onclick={cycleFade}
            aria-label={ui.passageDrill.fadeLabel}
          >
            {ui.passageDrill.fadeLabels[activeFade]}
          </button>
        </div>
      {/snippet}
    </TopBar>
    <h1 class="visually-hidden"><Title {title} /></h1>
    {#if lesson}
      <DrillStyleBar value={style} onselect={switchLessonStyle} />
    {/if}

    {#key session.queue.at}
      {#if shownAttempt.kind === 'tape'}
        <FormulaTape
          attempt={shownAttempt}
          onpick={onTapePick}
          oninspect={onTapeInspect}
          onnext={nextPassage}
        />
      {:else}
        <SpotError
          attempt={shownAttempt}
          onupdate={onAuditUpdate}
          onnext={nextPassage}
        />
      {/if}
    {/key}
  {:else}
    <div class="end" tabindex="-1" {@attach arrive}>
      <h1 class="visually-hidden"><Title {title} /></h1>
    {#if lesson}
      <DrillStyleBar value={style} onselect={switchLessonStyle} />
    {/if}
      {#if score.asked > 0}
        <p class="score">{ui.score(digits(score.clean), digits(score.asked))}</p>
        <p>{ui.scoreLabel}</p>
      {/if}
      <p class="note">
        <Mixed
          text={free
            ? ui.tryDone
            : style === 'audit'
              ? ui.passageDrill.doneAudit
              : ui.passageDrill.done}
        />
      </p>
      <button type="button" class="button" onclick={restart}>{ui.drillAgain}</button>
      <a class="button quiet" href={href(backRoute)}>{backLabel}</a>
      <a class="button quiet" href={href(HOME_ROUTE)}>{ui.home}</a>
    </div>
  {/if}
</main>

<style>
  .drill-page {
    min-block-size: 100dvh;
    max-inline-size: 32rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding-bottom: max(1.5rem, env(safe-area-inset-bottom, 0px));
  }
  .right-meta {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex: none;
  }
  .credit {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--right);
    font-variant-numeric: tabular-nums;
  }
  .fade-btn {
    min-block-size: 2.75rem;
    padding-inline: 0.75rem;
    border-radius: 999px;
    color: var(--muted);
    font-size: 0.8125rem;
    font-weight: 600;
    background: var(--tint);
    white-space: nowrap;
  }
  .fade-btn:active {
    scale: 0.96;
  }
  h1:not(.visually-hidden) {
    font: 700 var(--naskh-sentence)/1.7 var(--naskh);
  }
  .note {
    margin: 0.75rem 0 1.75rem;
    color: var(--muted);
  }
  .end {
    padding-top: 14vh;
  }
  .score {
    font: 700 var(--naskh-display)/1.6 var(--naskh);
    font-variant-numeric: tabular-nums;
  }
  .button + .button {
    margin-top: 0.625rem;
  }
</style>
