<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { loadExplanations, resolveGlossary } from '../content';
  import type { Lesson } from '../content/types';
  import Example from '../components/Example.svelte';
  import Mixed from '../components/Mixed.svelte';
  import Rich from '../components/Rich.svelte';
  import Summary from '../components/Summary.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { arrive } from '../lib/focus';
  import { progress } from '../lib/progress.svelte';
  import { go } from '../lib/router.svelte';
  import { openLessonDrillCount } from '../lib/session';
  import { backToArabic, helpLocale, meaningLocale, pageLocales, settings, shownLocale, term } from '../lib/display.svelte';
  import { bare } from '../lib/text';
  import { isKnown, wordsToAsk } from '../lib/words';
  import { digits, ui } from '../ui';
  import WarmUp from './WarmUp.svelte';

  let { lesson }: { lesson: Lesson } = $props();
  let attempt = $state(0);
  const explanation = $derived.by(() => {
    void attempt;
    return loadExplanations(lesson.id, pageLocales());
  });
  const snap = $derived(progress.snapshot());
  const lessonProgress = $derived(snap.lessons.get(lesson.id));
  const canDrillLesson = $derived(
    Boolean(lessonProgress?.done && lessonProgress.mastery < 1 && openLessonDrillCount(lesson, progress) > 0),
  );

  let step = $state(untrack(() => progress.snapshot().lessons.get(lesson.id)?.step ?? 0));
  let area = $state<HTMLElement>();

  /** New words are asked once, between the opening and the first step. */
  const words = $derived(wordsToAsk(lesson, meaningLocale(), snap.words));
  let warmUp = $state<'before' | 'on' | 'over'>('before');

  /** Said on the first page of the first lesson opened with a help language. */
  let hint = $state(untrack(() => helpLocale() !== null && !progress.snapshot().hints.has('help-toggle')));
  onMount(() => {
    if (hint) progress.record({ type: 'hint', hint: 'help-toggle' });
  });

  /** Centralized step/phase transition: resets Help Language, clears tip, scrolls to top. */
  function transition(apply: () => void) {
    apply();
    hint = false;
    backToArabic();
    window.scrollTo(0, 0);
  }

  function start() {
    if (warmUp === 'before' && words.length) {
      transition(() => {
        warmUp = 'on';
      });
    } else move(1);
  }

  async function begin() {
    transition(() => {
      warmUp = 'over';
    });
    // The lesson is drawn again first, so that its step can take the focus.
    await tick();
    move(1);
  }

  function move(to: number) {
    transition(() => {
      step = to;
      progress.record({ type: 'step', lessonId: lesson.id, step: to });
    });
    area?.focus({ preventScroll: true });
  }
</script>

{#if warmUp === 'on'}
  <WarmUp words={untrack(() => words)} ondone={begin} />
{:else}
{#await explanation then texts}
  {const { content, locale } = $derived(texts[shownLocale()]!)}
  {const lessonGlossary = $derived(resolveGlossary(lesson, locale, content.glossary))}
  {const cards = $derived(content.cards.length)}
  {const examples = $derived(lesson.examples.length)}
  <!-- One idea per step: opening, cards and examples in either order, the matn, then the summary. -->
  {const total = $derived(1 + cards + examples + (lesson.matn ? 1 : 0) + 1)}
  {const at = $derived(Math.max(0, Math.min(Math.floor(step), total - 1)))}
  {const last = $derived(at === total - 1)}
  <!-- Positions of this step among the cards and among the examples, from 1. -->
  {const cardAt = $derived(lesson.examplesFirst ? at - examples : at)}
  {const exampleAt = $derived(lesson.examplesFirst ? at : at - cards)}

  <main class="page">
    <TopBar label={term(lesson.title)} done={at + 1} {total} />

    {#if hint}<p class="tip">{ui.helpHint(helpLocale()?.toUpperCase() ?? '')}</p>{/if}

    <div class="step" bind:this={area} tabindex="-1" {@attach arrive}>
      {#if at > 0}<h1 class="visually-hidden" lang="ar" dir="rtl">{term(lesson.title)}</h1>{/if}
      {#key at}
        {#if at === 0}
          <h1 lang="ar" dir="rtl">{term(lesson.title)}</h1>
          <div class="goal" lang={locale}><Rich text={content.goal} /></div>
          {#if warmUp === 'before' && words.length}<p class="words">{ui.wordsFirst(digits(words.length))}</p>{/if}
        {:else if cardAt >= 1 && cardAt <= cards}
          {const card = $derived(content.cards[cardAt - 1]!)}
          <div lang={locale}>
            <h2><Mixed text={card.title} /></h2>
            <Rich text={card.body} />
          </div>
        {:else if exampleAt >= 1 && exampleAt <= examples}
          {const example = $derived(lesson.examples[exampleAt - 1]!)}
          {const notice = $derived(content.notice?.[example.id])}
          <h2 class="small">{ui.exampleOf(digits(exampleAt), digits(examples))}</h2>
          {#if notice}<div class="notice" lang={locale}><Rich text={notice} /></div>{/if}
          <Example
            {example}
            glosses={content.glosses?.[example.id]}
            translation={content.translations?.[example.id]}
            glossary={lessonGlossary}
            known={example.words.map((w) => isKnown(lesson, w.text, snap.words))}
            glossLang={locale}
            closed={!!notice}
            explain={exampleAt === 1}
          />
        {:else if last}
          <h2>{ui.summary}</h2>
          <Summary blocks={content.summary} dir={locale === 'ar' ? 'rtl' : 'ltr'} />
        {:else}
          <h2><Mixed text={lesson.matnSource ? ui.matnOf(lesson.matnSource) : ui.matn} /></h2>
          <blockquote lang="ar" dir="rtl">{lesson.matn}</blockquote>
          {#if content.matn}
            <div class="matn-meaning" lang={locale}>
              <Rich text={content.matn} />
              {#if content.matnNote}<div class="matn-note"><Rich text={content.matnNote} /></div>{/if}
            </div>
          {/if}
          {#if settings.terms === 'jarr' && lesson.matn && /خفض|مخفوض/.test(bare(lesson.matn))}
            <p class="test-out"><Mixed text={ui.matnTerm} raw /></p>
          {/if}
        {/if}
        {#if at > 0 && lessonGlossary}
          <details lang={locale} dir="ltr">
            <summary>{ui.lessonTerms}</summary>
            <dl>
              {#each Object.entries(lessonGlossary) as [name, meaning] (name)}
                <dt lang="ar" dir="rtl">{term(name)}</dt>
                <dd><Mixed text={meaning} /></dd>
              {/each}
            </dl>
          </details>
        {/if}
      {/key}
    </div>

    <nav class="sticky-nav">
      {#if last}
        <button class="button" onclick={() => go(`quiz-${lesson.id}`)}>{ui.startQuiz}</button>
      {:else}
        <button class="button" onclick={() => (at === 0 ? start() : move(at + 1))}>{at === 0 ? ui.start : ui.next}</button>
      {/if}
      {#if at === 0}
        {#if canDrillLesson}
          <a class="button quiet" href="#drill-lesson-{lesson.id}">{ui.practiseLesson}</a>
        {/if}
        <button class="button quiet" onclick={() => go(`quiz-${lesson.id}`)}>{ui.testOut}</button>
        <p class="test-out">{ui.testOutNote}</p>
      {:else}
        <div class="more">
          <button onclick={() => move(at - 1)}>{ui.back}</button>
          {#if !last}<button onclick={() => go(`quiz-${lesson.id}`)}>{ui.toQuiz}</button>{/if}
        </div>
      {/if}
    </nav>
  </main>
{:catch}
  <main class="page">
    <TopBar label={term(lesson.title)} done={0} total={1} />
    <h1 class="visually-hidden" tabindex="-1" {@attach arrive}>{term(lesson.title)}</h1>
    <p class="note">{ui.loadFailed}</p>
    <button class="button" onclick={() => attempt++}>{ui.tryAgain}</button>
    <a class="button quiet" href="#home">{ui.home}</a>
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
