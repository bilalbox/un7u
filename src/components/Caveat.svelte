<script lang="ts">
  /** Says that a word needs lessons the learner has not completed, and links to them. */
  import type { Lesson } from '../content/types';
  import { href } from '../lib/route';
  import { lessonTitle, ui } from '../ui';
  import Mixed from './Mixed.svelte';
  import Title from './Title.svelte';

  let { lessons }: { lessons: readonly Lesson[] } = $props();
</script>

<p>
  <Mixed text={ui.notCovered(lessons.length)} />
  {#each lessons as lesson, i}<a href={href({ name: 'lesson', id: lesson.id })}><Title title={lessonTitle(lesson)} inline /></a>{i < lessons.length - 1 ? ui.listComma : ''}{/each}
</p>

<style>
  p {
    max-width: none;
    margin-top: 0.75rem;
    padding: 0.6rem 0.9rem;
    border-radius: 0.75rem;
    background: var(--raised);
    color: var(--ink);
    font: 400 var(--text-small)/1.7 var(--sans);
  }
  a {
    /* Inline, so that the comma stays on its line. */
    unicode-bidi: isolate;
    padding-block: 0.35rem;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 0.35em;
  }
</style>
