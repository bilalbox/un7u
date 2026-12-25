<script lang="ts">
  import { untrack } from 'svelte';
  import type { Example, Locale } from '../content/types';
  import { stateOf } from '../lib/irab';
  import { settings } from '../lib/settings.svelte';
  import { partsOf } from '../lib/signs';
  import { term } from '../lib/terms';
  import { ui } from '../ui';
  import Signed from './Signed.svelte';
  import Mixed from './Mixed.svelte';
  import Tree from './Tree.svelte';

  /** Mounted fresh for every example. */
  let { example, glosses, translation, glossary, known, glossLang, closed = false, explain = false }: {
    example: Pick<Example, 'words' | 'source'> & Partial<Pick<Example, 'tree'>>;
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
  } = $props();
  // Start on the word the lesson is about, or on none if the learner is to look first.
  let selected = $state(untrack(() => (closed ? -1 : Math.max(0, example.words.findIndex((w) => w.focus)))));
  let tapped = $state<number[]>([]);
  const hides = $derived(Boolean(glosses && known?.some(Boolean)));
  const word = $derived(example.words[selected]);
  const signs = $derived(settings.marks === 'signs');
  /** In colour, a word whose phrase holds the place, not the word itself, stays plain. */
  const caseState = $derived(word && (!signs || partsOf(word).length > 0) ? stateOf(word.irab) : null);
  const guide = $derived(glossary && word?.guide);

  function pick(i: number) {
    selected = i;
    if (!tapped.includes(i)) tapped.push(i);
  }
</script>

<div class="sentence" lang="ar" dir="rtl" role="group" aria-label={example.words.map((w) => w.text).join(' ')}>
  {#each example.words as w, i (i)}
    <button aria-pressed={i === selected} class={selected < 0 ? null : stateOf(w.irab)} onclick={() => pick(i)}>
      <Signed word={w} shown={selected >= 0} />
      {#if glosses?.[i]}<span class={['gloss', known?.[i] && !tapped.includes(i) && 'hidden']} lang={glossLang} dir="ltr">{glosses[i]}</span>{/if}
    </button>
  {/each}
</div>

{#if example.source}<p class="hint source" lang="ar" dir="rtl">{example.source}</p>{/if}
{#if translation && selected >= 0}
  <p class="translation" lang={glossLang} dir="ltr"><Mixed text={translation} /></p>
{/if}
<div class={['irab', caseState]} lang="ar" dir="rtl" aria-live="polite">
  {#if word}
    <p class={['word', { signs }]}>{#if signs}<Signed {word} />{:else if guide?.[3]}{word.text.slice(0, -guide[3].length)}<span>{guide[3]}</span>{:else}{word.text}{/if}</p>
    {#if guide && glossary}
      <dl lang={glossLang} dir="ltr">
        <dt>{ui.wordRole}</dt>
        <dd><bdi lang="ar" dir="rtl">{term(guide[0])}</bdi> — <Mixed text={glossary[guide[0]]!} /></dd>
        {#if guide.length === 4}
          <dt>{ui.wordCase}</dt>
          <dd><bdi lang="ar" dir="rtl">{term(guide[1])}</bdi></dd>
          <dt>{ui.wordMarker}</dt>
          <dd><bdi lang="ar" dir="rtl">{guide[2]} · {guide[3]}</bdi></dd>
        {/if}
      </dl>
    {/if}
    <p>{term(word.irab)}</p>
  {/if}
</div>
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
    font: 400 2.4rem/1.95 var(--naskh);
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
    font: 400 0.8125rem/1.35 var(--sans);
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
    font: 700 1.75rem/1.8 var(--naskh);
    color: var(--c, var(--ink));
  }
  .word.signs {
    color: var(--ink);
  }
  .word > span {
    background: var(--tint);
    text-decoration: underline;
    text-underline-offset: 0.3em;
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
    font: 400 1rem/1.6 var(--sans);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  bdi {
    font: 700 1.25rem/1.5 var(--naskh);
  }
  .source {
    margin-bottom: 0.75rem;
  }
  .hint {
    color: var(--muted);
    font-size: 0.9375rem;
  }
</style>
