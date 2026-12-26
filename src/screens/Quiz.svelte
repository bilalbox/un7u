<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { lessons, loadExplanations, nextLesson, type Explanations } from '../content';
  import type { Collection, Lesson, Passage } from '../content/types';
  import Bar from '../components/Bar.svelte';
  import Caveat from '../components/Caveat.svelte';
  import Example from '../components/Example.svelte';
  import Icon from '../components/Icon.svelte';
  import Mixed from '../components/Mixed.svelte';
  import Question from '../components/Question.svelte';
  import Rich from '../components/Rich.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { PASS, answer, drillQuiz, freeDrill, masteries, missingFor, practiceQuiz, quizOf, reviewQuiz, saveQuiz } from '../lib/progress.svelte';
  import { search } from '../lib/examples.svelte';
  import { localize, type Item } from '../lib/questions';
  import { dirOf } from '../lib/text';
  import { backToArabic, pageLocales, shownLocale } from '../lib/settings.svelte';
  import { term } from '../lib/terms';
  import { digits, gain, percent, ui, wholePercent } from '../ui';

  /** Quiz of one lesson, an i'rab drill, any passages (`free`), practice on examples, or (with none) a review of due questions. */
  let { lesson, drill, free, practice = false }: {
    lesson?: Lesson;
    drill?: Collection;
    free?: Collection | 'found';
    practice?: boolean;
  } = $props();

  const make = () => (lesson ? quizOf(lesson) : drill ? drillQuiz(drill) : free ? freeDrill(free, search.passages) : practice ? practiceQuiz(search.practise) : reviewQuiz());
  const title = $derived((lesson && term(lesson.title)) ?? (drill ? ui.collections[drill] : free ? (free === 'found' ? ui.examples : ui.collections[free]) : practice ? ui.examples : ui.reviewTitle));

  const back = $derived(practice || free === 'found' ? 'examples' : free ? 'drills' : '');

  const opening = untrack(make);
  let queue = $state.raw<Item[]>(opening);
  let total = $state(opening.length);
  let at = $state(0);
  let firstTry = $state(0);
  let result = $state<{ correct: boolean; solution: () => string } | null>(null);
  let nextButton = $state<HTMLButtonElement>();

  /** Mastery when the session began, to show what it added. */
  let before = $state.raw(untrack(masteries));
  const GROWN = 4;
  const grown = $derived.by(() => {
    const now = masteries();
    return lessons
      .map((l) => ({ lesson: l, from: before.get(l.id)!, to: now.get(l.id)! }))
      .filter(({ from, to }) => wholePercent(to) > wholePercent(from))
      .sort((a, b) => b.to - b.from - (a.to - a.from))
      .slice(0, GROWN);
  });

  const item = $derived(queue[at]);
  /** Missed questions come back at the end until they are answered right. */
  const retry = $derived(at >= total);
  const solved = $derived(at - (queue.length - total) + (result ? 1 : 0));

  async function onanswer(correct: boolean, solution: () => string) {
    if (!item) return;
    result = { correct, solution };
    if (retry) {
      if (!correct) queue = [...queue, item];
    } else {
      answer(item, correct);
      if (correct) firstTry++;
      else queue = [...queue, item];
    }
    await tick();
    nextButton?.focus({ preventScroll: true });
  }

  function next() {
    backToArabic();
    result = null;
    at++;
    window.scrollTo(0, 0);
    if (at >= queue.length && lesson) saveQuiz(lesson.id, firstTry / total);
  }

  function restart() {
    backToArabic();
    before = masteries();
    queue = make();
    total = queue.length;
    at = 0;
    firstTry = 0;
    result = null;
  }

  /** The wording of the question and why its answer is right, in each language of the page. */
  const texts = $derived(item?.lesson ? loadExplanations(item.lesson.id, pageLocales()) : Promise.resolve<Explanations>({}));

  /** Passages met in this session, to read their full i'rab at the end. */
  const passages = $derived([...new Set(queue.map((i) => i.passage).filter((p): p is Passage => p !== undefined))]);
</script>

<main class={['page', result && 'answered']}>
  {#if total === 0}
    <TopBar label={title} done={0} total={1} {back} />
    <h1>{title}</h1>
    <p class="note">{drill ? ui.drillsLocked : practice ? ui.practiseNone : ui.reviewEmpty}</p>
    <a class="button" href="#home">{ui.home}</a>
  {:else if item}
    <TopBar label={title} done={solved} {total} {back} />
    {#if retry}<p class="retry">{ui.retryNote}</p>{/if}
    {#if item.early?.length && !result}<p class="early">{ui.notCoveredTag}</p>{/if}
    {#key at}
      <!-- A switch of language changes the question in place: what was picked or typed stays. -->
      {#await texts then all}
        {const content = $derived(all[shownLocale()]?.content)}
        <Question item={content ? localize(item, content) : item} {onanswer} />
      {/await}
    {/key}

    {#if result}
      <section class={['result', result.correct ? 'right' : 'wrong']} aria-live="polite">
        <div class="inner">
          <p class="verdict">
            <Icon name={result.correct ? 'check' : 'close'} />
            {result.correct ? ui.right : ui.wrong}
          </p>
          {const solution = $derived(result?.solution() ?? '')}
          {#if !result.correct && !item.note?.endsWith(solution)}<p><b>{ui.answerIs}</b> <bdi dir={dirOf(solution)}><Mixed text={solution} /></bdi></p>{/if}
          {#if item.note}<Rich text={item.note} />{/if}
          {#if item.early?.length}<Caveat lessons={item.early} />{/if}
          {#if !item.note}
            {#await texts then all}
              {const why = $derived(all[shownLocale()])}
              {const text = $derived(why?.content.why[item.question.id])}
              {#if text}<div lang={why?.locale}><Rich {text} /></div>{/if}
            {/await}
          {/if}
          <button class="button" bind:this={nextButton} onclick={next}>
            {at + 1 >= queue.length ? ui.finish : ui.next}
          </button>
        </div>
      </section>
    {/if}
  {:else}
    {const share = $derived(firstTry / total)}
    {const following = $derived(lesson && nextLesson(lesson.id))}
    <div class="end">
      <p class="score">{ui.score(digits(firstTry), digits(total))}</p>
      <p>{ui.scoreLabel}</p>
      <p class="note"><Mixed text={drill ? ui.drillDone : free ? ui.tryDone : practice ? ui.practiceDone : !lesson ? ui.reviewDone : share >= PASS ? ui.passed : ui.notPassed} /></p>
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
      {#if lesson && share >= PASS && following}
        <a class="button" href="#lesson-{following.id}"><span><Mixed text={ui.nextLesson(following.title)} /></span></a>
      {/if}
      {#if lesson}
        <button class={['button', share >= PASS && following && 'quiet']} onclick={restart}>{ui.again}</button>
        {#if share < PASS}<a class="button quiet" href="#lesson-{lesson.id}">{ui.lessonAgain}</a>{/if}
      {/if}
      {#if practice || free}
        <button class="button" onclick={restart}>{ui.drillAgain}</button>
        {#if back === 'examples'}<a class="button quiet" href="#examples">{ui.backToExamples}</a>{/if}
      {/if}
      {#if drill}<button class="button" onclick={restart}>{ui.drillAgain}</button>{/if}
      <a class={['button', (lesson || drill || free || practice) && 'quiet']} href="#home">{ui.home}</a>
      {#if passages.length}
        <h2><Mixed text={ui.readParsing} /></h2>
        {#each passages as passage}
          <details>
            <summary lang="ar" dir="rtl">{passage.words.map((w) => w.text).join(' ')}</summary>
            <Example example={passage} missing={passage.words.map(missingFor)} />
          </details>
        {/each}
      {/if}
    </div>
  {/if}
</main>

<style>
  .page {
    min-height: 100dvh;
  }
  .answered {
    /* Room to scroll the question above the result panel. */
    padding-bottom: 19rem;
  }
  h1 {
    font: 700 2.5rem/1.7 var(--naskh);
  }
  .note {
    margin: 0.75rem 0 1.75rem;
    color: var(--muted);
  }
  .retry {
    color: var(--muted);
    font-size: 0.9375rem;
  }

  .early {
    width: fit-content;
    margin-bottom: 0.75rem;
    padding: 0.1rem 0.8rem;
    border-radius: 1rem;
    background: var(--tint);
    font-size: 0.9375rem;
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
    font-size: 1.1875rem;
    font-weight: 600;
  }
  .result .button {
    margin-top: 1rem;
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
    font: 700 3.25rem/1.6 var(--naskh);
  }
  .end h2 {
    margin: 2rem 0 0.5rem;
    font-size: 1.125rem;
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
  }
  .line b {
    margin-inline-end: 0.5rem;
    color: var(--right);
  }
  .title {
    padding-bottom: 0.25rem;
    font: 400 1.375rem/1.7 var(--naskh);
  }

  details {
    border-top: 1px solid var(--line);
  }
  summary {
    padding: 0.35rem 0;
    font: 400 1.6rem/1.9 var(--naskh);
    cursor: pointer;
  }
  .end .button + .button {
    margin-top: 0.625rem;
  }
</style>
