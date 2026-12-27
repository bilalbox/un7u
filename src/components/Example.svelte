<script lang="ts">
  import { untrack } from 'svelte';
  import type { DrillWord, Example, Lesson, Locale, Word } from '../content/types';
  import { analyze } from '../lib/irab';
  import { shownLocale, term } from '../lib/display.svelte';
  import { wordBreakdown } from '../lib/glossary';
  import { ui } from '../ui';
  import Signed from './Signed.svelte';
  import Caveat from './Caveat.svelte';
  import Mixed from './Mixed.svelte';
  import Tree from './Tree.svelte';

  /** Mounted fresh for every example. */
  let { example, glosses, translation, glossary, known, glossLang, closed = false, explain = false, missing }: {
    example: Pick<Example, 'source'> & { words: readonly (Word | DrillWord)[] } & Partial<Pick<Example, 'tree'>>;
    /** The meaning of each word, shown below it. */
    glosses?: string[];
    translation?: string;
    glossary?: Record<string, string>;
    /** Words the learner knows: their meaning is hidden until they are tapped. */
    known?: boolean[];
    glossLang?: Locale;
    closed?: boolean;
    /** The first example of a lesson: says how to use it and how to read the tree. */
    explain?: boolean;
    /** Lessons to complete before each word's i'rab can be understood. */
    missing?: readonly (readonly Lesson[])[];
  } = $props();
  // Start on the word the lesson is about, or on none if the learner is to look first.
  let selected = $state(untrack(() => (closed ? -1 : Math.max(0, example.words.findIndex((w) => w.focus)))));
  let tapped = $state<number[]>([]);
  const hides = $derived(Boolean(glosses && known?.some(Boolean)));
  const word = $derived(example.words[selected]);
  const caseState = $derived(word ? analyze(word).state : null);
  const activeLang = $derived(glossLang ?? shownLocale());
  const breakdown = $derived(word ? wordBreakdown(word, activeLang, glossary) : null);

  function pick(i: number) {
    selected = i;
    if (!tapped.includes(i)) tapped.push(i);
  }
</script>

<div class="sentence" lang="ar" dir="rtl" role="group" aria-label={example.words.map((w) => w.text).join(' ')}>
  {#each example.words as w, i (i)}
    <button aria-pressed={i === selected} onclick={() => pick(i)}>
      <Signed word={w} shown={selected >= 0} />
      {#if glosses?.[i]}<span class={['gloss', known?.[i] && !tapped.includes(i) && 'hidden']} lang={glossLang} dir="ltr">{glosses[i]}</span>{/if}
    </button>
  {/each}
</div>

{#if example.source}<p class="hint source" lang="ar" dir="rtl">{example.source}</p>{/if}
{#if translation && selected >= 0}
  <p class="translation" lang={activeLang} dir="ltr"><Mixed text={translation} raw /></p>
{/if}
<div class={['irab', caseState]} lang="ar" dir="rtl" aria-live="polite">
  {#if word}
    <p class="word"><Signed {word} /></p>
    {#if breakdown}
      <dl lang={activeLang} dir="ltr">
        {#if breakdown.role}
          <dt>{ui.wordRole}</dt>
          <dd>
            <bdi lang="ar" dir="rtl">{term(breakdown.role.term)}</bdi>{#if breakdown.role.gloss}{' — '}<Mixed text={breakdown.role.gloss} />{/if}
          </dd>
        {/if}
        {#if breakdown.status}
          <dt>{ui.wordCase}</dt>
          <dd>
            <bdi lang="ar" dir="rtl">{term(breakdown.status.term)}</bdi>{#if !word.guide && breakdown.status.gloss}{' — '}<Mixed text={breakdown.status.gloss} />{/if}
          </dd>
        {/if}
        {#if breakdown.marker}
          <dt>{ui.wordMarker}</dt>
          <dd>
            <bdi lang="ar" dir="rtl">{term(breakdown.marker.term)}{breakdown.marker.detail ? ` · ${breakdown.marker.detail}` : ''}</bdi>{#if !word.guide && breakdown.marker.gloss}{' — '}<Mixed text={breakdown.marker.gloss} />{/if}
          </dd>
        {/if}
        {#if breakdown.builtOn}
          <dt>{ui.wordBuiltOn}</dt>
          <dd>
            <bdi lang="ar" dir="rtl">{term(breakdown.builtOn.term)}</bdi>{#if breakdown.builtOn.gloss}{' — '}<Mixed text={breakdown.builtOn.gloss} />{/if}
          </dd>
        {/if}
      </dl>
    {/if}
    <p>{term(word.irab)}</p>
  {/if}
</div>
{#if word && missing?.[selected]?.length}<div class="caveat"><Caveat lessons={missing[selected]!} /></div>{/if}
{#if explain || !example.tree || selected < 0}<p class="hint"><Mixed text={translation ? ui.tapSentence : hides ? ui.tapGloss : ui.tapWord} /></p>{/if}
<!-- The tree gives the answer away, so it waits until the learner has tried a word. -->
{#if example.tree && selected >= 0}
  <Tree tree={example.tree} />
  {#if explain}<p class="hint"><Mixed text={ui.treeNote} /></p>{/if}
{/if}

<style>
  .sentence {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.1rem;
    margin: 0.5rem -0.6rem 1.25rem;
    font: 400 var(--naskh-sentence)/1.95 var(--naskh);
  }
  button {
    padding: 0 0.34em;
    border-radius: 0.6rem;
  }
  .gloss {
    display: block;
    /* A long gloss takes a second line instead of pushing the words apart. */
    max-width: 7.5rem;
    margin: -0.5rem auto 0;
    padding-bottom: 0.5rem;
    font: 400 var(--text-micro)/1.35 var(--sans);
    color: var(--muted);
    text-align: center;
    text-wrap: balance;
  }
  /* Keeps its place, so that the sentence does not move when it appears. */
  .hidden {
    visibility: hidden;
  }
  button[aria-pressed='true'] {
    --behind: var(--tint);
    background: var(--tint);
  }
  @media (forced-colors: active) {
    /* Tall letters: the ground that is forced behind text would cut the border. */
    button {
      forced-color-adjust: none;
      color: CanvasText;
    }
    button[aria-pressed='true'] {
      --behind: Canvas;
      border: 3px solid Highlight;
      background: Canvas;
    }
  }
  .raf {
    --c: var(--raf);
  }
  .nasb {
    --c: var(--nasb);
  }
  .khafd {
    --c: var(--khafd);
  }
  .jazm {
    --c: var(--jazm);
  }
  .irab {
    min-height: 7.5rem;
    padding-top: 1rem;
    border-top: 3px solid var(--c, var(--control));
  }
  .word {
    font: 700 var(--naskh-verse)/1.8 var(--naskh);
  }
  .translation {
    margin-bottom: 0.75rem;
    line-height: 1.5;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.25rem 1rem;
    margin: 0.5rem 0;
    font: 400 var(--text-body)/1.6 var(--sans);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  bdi {
    font: 700 var(--naskh-term)/1.5 var(--naskh);
  }
  .caveat {
    margin-bottom: 0.75rem;
  }
  .source {
    margin-bottom: 0.75rem;
  }
  .hint {
    color: var(--muted);
    font-size: var(--text-small);
  }
</style>
