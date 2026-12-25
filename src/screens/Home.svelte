<script lang="ts">
  import { UNITS, lessonNumber, lessons } from '../content';
  import Dotted from '../components/Dotted.svelte';
  import Mixed from '../components/Mixed.svelte';
  import Icon from '../components/Icon.svelte';
  import { stateOf } from '../lib/irab';
  import { currentLesson, dueCount, recordOf, statusOf } from '../lib/progress.svelte';
  import { term } from '../lib/terms';
  import { digits, ui } from '../ui';

  const current = currentLesson();
  const example = current.examples[0]!;
  const due = $derived(dueCount());
  const units = Object.entries(UNITS).map(([n, name]) => ({
    n: Number(n),
    name,
    lessons: lessons.filter((l) => l.unit === Number(n)),
  }));
  const doneIn = (list: typeof lessons) =>
    list.filter((l) => ['done', 'mastered'].includes(statusOf(l))).length;
</script>

<main class="page">
  <header>
    <div>
      <h1 lang="ar" dir="rtl">{ui.appName}</h1>
      <p><Mixed text={ui.appLine} /></p>
    </div>
    <a class="settings" href="#options" aria-label={ui.settings}><Icon name="settings" /></a>
  </header>

  <section class="now" aria-labelledby="now-title">
    <p class="sample" lang="ar" dir="rtl" aria-hidden="true">
      {#each example.words as w}<Dotted text={w.text} state={stateOf(w.irab)} />{' '}{/each}
    </p>
    <p class="count">{ui.lessonOf(digits(lessonNumber(current.id)), digits(lessons.length))}</p>
    <h2 id="now-title" lang="ar" dir="rtl">{term(current.title)}</h2>
    <a class="button" href="#lesson-{current.id}">{recordOf(current.id)?.step ? ui.resume : ui.start}</a>
    {#if due > 0}
      <a class="button quiet" href="#review">{ui.reviewDue(digits(due))}</a>
    {/if}
  </section>

  <a class="drills" href="#drills">
    <span>
      <b><Mixed text={ui.drills} /></b>
      <Mixed text={ui.drillsLine} />
    </span>
    <span class="sample-small" aria-hidden="true">أَعْرِبْ</span>
  </a>

  {#each units as unit}
    <details open={unit.n === current.unit}>
      <summary>
        <h2 lang="ar" dir="rtl">{term(unit.name)}</h2>
        <span>{ui.score(digits(doneIn(unit.lessons)), digits(unit.lessons.length))}</span>
      </summary>
      <ol>
        {#each unit.lessons as lesson}
          {const status = $derived(statusOf(lesson))}
          <li>
            <a href="#lesson-{lesson.id}">
              <span class="n">{digits(lessonNumber(lesson.id))}</span>
              <span class="title" lang="ar" dir="rtl">{term(lesson.title)}</span>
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
  header {
    display: flex;
    justify-content: space-between;
    align-items: start;
  }
  h1 {
    font: 700 2.25rem/1.5 var(--naskh);
    margin-bottom: 0.375rem;
  }
  header p {
    color: var(--muted);
    font-size: 0.9375rem;
  }
  .settings {
    display: grid;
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
    font-size: 0.9375rem;
  }
  .now h2 {
    font-size: 1.375rem;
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
    margin-bottom: 2rem;
    padding: 1rem 1.25rem;
    border-radius: 0.75rem;
    background: var(--tint);
    font-size: 0.9375rem;
  }
  .drills b {
    display: block;
    font-size: 1.125rem;
  }
  .sample-small {
    font: 700 1.9rem/1.5 var(--naskh);
  }

  details {
    border-top: 1px solid var(--line);
  }
  details:last-of-type {
    border-bottom: 1px solid var(--line);
  }
  summary {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.85rem 0;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary h2 {
    font-size: 1.125rem;
    font-weight: 600;
  }
  summary span {
    color: var(--muted);
    font-size: 0.9375rem;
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
    font-size: 1rem;
  }
  .title {
    flex: 1;
    font: 400 1.5rem/1.7 var(--naskh);
  }
  .status {
    display: grid;
    place-items: center;
    width: 1.625rem;
    height: 1.625rem;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1.5px var(--control);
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
