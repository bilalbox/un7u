<script lang="ts">
  /**
   * Minimal flow-state screen powering `#drill-numbers` and `#try-numbers`.
   * Alternates Tap Build and Spot Error items via `createNumberSession()`.
   */
  import { untrack } from 'svelte';
  import Mixed from '../components/Mixed.svelte';
  import NumberAudit from '../components/NumberAudit.svelte';
  import NumberBuild from '../components/NumberBuild.svelte';
  import ReportAbout from '../components/ReportAbout.svelte';
  import Title from '../components/Title.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { backToArabic } from '../lib/display.svelte';
  import { arrive } from '../lib/focus';
  import { createNumberSession, type NumberSession, type NumberSessionMode } from '../lib/number-session';
  import type { NumberAttempt, NumberAuditAttempt, NumberBuildAttempt } from '../lib/number-attempt';
  import { progress } from '../lib/progress.svelte';
  import { HOME_ROUTE, href } from '../lib/route';
  import { digits, ui, uiTitle } from '../ui';

  let { mode }: { mode: NumberSessionMode } = $props();

  const build = () =>
    createNumberSession({
      mode,
      progress,
      onStep: backToArabic,
    });

  let session = $state.raw<NumberSession>(untrack(build));
  let attempt = $state.raw<NumberAttempt | null>(untrack(() => session.attempt));

  function onBuildPick(next: NumberBuildAttempt) {
    attempt = next;
    if (next.finished) session = session.commit(next);
  }

  function onBuildInspect(next: NumberBuildAttempt) {
    attempt = next;
  }

  function onAuditUpdate(next: NumberAuditAttempt) {
    attempt = next;
    if (next.resolved) session = session.commit(next);
  }

  function nextItem() {
    session = session.advance();
    attempt = session.attempt;
    window.scrollTo(0, 0);
  }

  function restart() {
    session = session.restart();
    attempt = session.attempt;
    window.scrollTo(0, 0);
  }
</script>

<main class="page num-page">
  {#if !session.queue.done && attempt}
    <ReportAbout about={`${attempt.key} ${attempt.kind}`} />
    <TopBar done={session.queue.solved} total={session.queue.total} back={{ name: 'drills' }} />
    <h1 class="visually-hidden"><Title title={uiTitle((s) => s.numbers.title)} /></h1>
    {#if session.queue.isRetry}<p class="retry">{ui.retryNote}</p>{/if}

    {#key session.queue.at}
      {#if attempt.kind === 'build'}
        <NumberBuild
          {attempt}
          onpick={onBuildPick}
          oninspect={onBuildInspect}
          onnext={nextItem}
        />
      {:else}
        <NumberAudit
          {attempt}
          onupdate={onAuditUpdate}
          onnext={nextItem}
        />
      {/if}
    {/key}
  {:else}
    <div class="end" tabindex="-1" {@attach arrive}>
      <h1 class="visually-hidden"><Title title={uiTitle((s) => s.numbers.title)} /></h1>
      <p class="score">{ui.score(digits(session.queue.firstTry), digits(session.queue.total))}</p>
      <p>{ui.scoreLabel}</p>
      <p class="note">
        <Mixed text={mode === 'free' ? ui.numbers.tryDone : ui.numbers.done} />
      </p>
      <button type="button" class="button" onclick={restart}>
        {ui.drillAgain}
      </button>
      <a class="button quiet" href={href({ name: 'drills' })}>{ui.passageDrill.backToDrills}</a>
      <a class="button quiet" href={href(HOME_ROUTE)}>{ui.home}</a>
    </div>
  {/if}
</main>

<style>
  .num-page {
    min-block-size: 100dvh;
    max-inline-size: 32rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding-bottom: max(1.5rem, env(safe-area-inset-bottom, 0px));
  }
  .retry {
    color: var(--muted);
    font-size: var(--text-small);
    text-align: center;
    max-width: none;
  }
  .end { padding-top: 14vh; }
  .score { font: 700 var(--naskh-display)/1.6 var(--naskh); font-variant-numeric: tabular-nums; }
  .note { margin: 0.75rem 0 1.75rem; color: var(--muted); }
  .button + .button { margin-top: 0.625rem; }
</style>
