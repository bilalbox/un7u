<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { learn } from '../lib/hints.svelte';
  import { bank, checkCloze, checkTyped, choices, clozeGroups, findWords, parseBlanks, say, shuffle, type Choice, type Item } from '../lib/questions';
  import { term } from '../lib/terms';
  import { dirOf } from '../lib/text';
  import { ui } from '../ui';
  import HowTo from './HowTo.svelte';
  import Icon from './Icon.svelte';
  import Labels from './Labels.svelte';
  import Marked from './Marked.svelte';
  import Mixed from './Mixed.svelte';

  /**
   * Mounted fresh for every question (keyed by the parent). The wording may change while it is
   * shown, when the page switches language; the order and what the learner did stay.
   */
  let { item, onanswer, unsure = false }: {
    item: Item;
    onanswer: (correct: boolean, solution: () => string) => void;
    /** Offers "I don't know" below the choices too. */
    unsure?: boolean;
  } = $props();
  const q = $derived(item.question);
  const prompt = $derived('prompt' in q ? say(q.prompt) : '');
  const way = $derived(q.type === 'label' ? q.kind : q.type);
  /** A fixed shuffle of the places in a list. */
  const orderOf = (list: unknown[]): number[] => shuffle([...list.keys()]);
  const inputId = $props.id();

  let answered = $state(false);

  function finish(correct: boolean, solution: () => string) {
    answered = true;
    learn(way);
    onanswer(correct, solution);
  }

  /** The sentence, with all its marks once the question is answered. */
  const sentence = $derived((answered && item.reveal) || q.sentence);
  const quran = $derived(item.collection === 'quran');

  // Multiple choice and "tap the word"
  const choiceOrder = untrack(() => (q.type === 'choice' ? orderOf(choices(q)) : []));
  const options = $derived.by((): Choice[] => {
    if (q.type === 'find') return findWords(q);
    if (q.type !== 'choice') return [];
    const all = choices(q);
    return choiceOrder.map((i) => all[i]!);
  });
  const shown = $derived(q.type === 'find' && answered && item.reveal ? findWords({ ...q, sentence: item.reveal }) : options);
  let picked = $state<number | null>(null);

  function pick(i: number) {
    if (answered) return;
    picked = i;
    finish(options[i]!.correct, () => shown.find((o) => o.correct)!.text);
  }

  // Blanks
  const text = $derived(q.type === 'cloze' || q.type === 'type' ? q.text : '');
  const blanks = $derived(parseBlanks(text).blanks);
  const groups = $derived(clozeGroups(text));

  // Word bank: `placed[blank]` is the index of a bank word
  const bankOrder = untrack(() => (q.type === 'cloze' ? orderOf(bank(q)) : []));
  const words = $derived.by(() => {
    const all = q.type === 'cloze' ? bank(q) : [];
    return bankOrder.map((i) => all[i]!);
  });
  let placed = $state<(number | null)[]>(untrack(() => blanks.map(() => null)));
  let marks = $state<boolean[]>([]);
  /** The blank that the next word goes into. */
  const next = $derived(answered ? -1 : placed.indexOf(null));

  function place(w: number) {
    if (answered) return;
    const at = placed.indexOf(w);
    if (at >= 0) placed[at] = null;
    else {
      const free = placed.indexOf(null);
      if (free >= 0) placed[free] = w;
    }
  }

  function checkBank() {
    if (q.type !== 'cloze') return;
    marks = checkCloze(q, placed.map((w) => (w === null ? null : words[w]!)));
    finish(marks.every(Boolean), () => blanks.map((b) => b.accepted[0]).join('، '));
  }

  // Typed answer
  let typed = $state('');
  let typedRight = $state(false);

  function checkInput(event: SubmitEvent) {
    event.preventDefault();
    if (q.type !== 'type' || answered || !typed.trim()) return;
    typedRight = checkTyped(q, typed);
    finish(typedRight, () => blanks[0]!.accepted[0]!);
  }
</script>

{#snippet how()}
  {#if !answered}<HowTo {way} />{/if}
{/snippet}

{#snippet source()}
  {#if item.passage}<p class="source" lang="ar" dir="rtl">{item.passage.source}</p>{/if}
{/snippet}

{#snippet blanksIn(slot: Snippet<[number]>)}
  <p class="blanks" dir={dirOf(text)}>
    {#each groups as g}<bdi dir={g.arabic ? 'rtl' : 'ltr'}
        >{#each g.parts as part}{#if 'text' in part}{#if part.bold}<b>{term(part.text)}</b>{:else}{term(part.text)}{/if}{:else}{@render slot(part.blank)}{/if}{/each}</bdi
      >{/each}
  </p>
{/snippet}

{#snippet bankBlank(n: number)}{const w = $derived(placed[n])}<button
    class={['blank', w !== null && 'full', n === next && 'next', answered && (marks[n] ? 'right' : 'wrong')]}
    dir="auto"
    disabled={answered || w === null}
    aria-label={w === null || w === undefined ? ui.emptyBlank : term(words[w]!)}
    onclick={() => (placed[n] = null)}>{w === null || w === undefined ? '' : term(words[w]!)}</button
  >{/snippet}

{#snippet typedBlank()}<label
    for={inputId}
    class={['blank', typed && 'full', answered && (typedRight ? 'right' : 'wrong')]}
    dir="auto">{typed}</label
  >{/snippet}

{#if q.type === 'label'}
  <h2 dir={dirOf(prompt)}><Mixed text={prompt} /></h2>
  {@render how()}
  <Labels question={q} onanswer={(correct) => finish(correct, () => '')} />
{:else if q.type === 'choice'}
  <h2 dir={dirOf(prompt)}><Mixed text={prompt} /></h2>
  {#if sentence}<Marked text={sentence} {quran} />{/if}
  {@render source()}
  <div class="gap">{@render how()}</div>
  <ul class="options">
    {#each options as o, i}
      <li>
        <button
          class={['option', answered && o.correct && 'right', answered && picked === i && !o.correct && 'wrong']}
          disabled={answered}
          onclick={() => pick(i)}
        >
          <span dir={dirOf(o.text)}><Mixed text={o.text} /></span>
          {#if answered && o.correct}<Icon name="check" />{:else if answered && picked === i}<Icon name="close" />{/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if unsure && !answered}
    <button class="skip" onclick={() => finish(false, () => (q.type === 'choice' ? q.correct : ''))}>{ui.dontKnow}</button>
  {/if}
{:else if q.type === 'find'}
  <h2 dir={dirOf(prompt)}><Mixed text={prompt} /></h2>
  {@render how()}
  <div class="find" lang="ar" dir="rtl">
    {#each shown as o, i}
      {#if o.about}
        <span class="about">{o.text}</span>
      {:else}
        <button
          class={[answered && o.correct && 'right', answered && picked === i && !o.correct && 'wrong']}
          disabled={answered}
          onclick={() => pick(i)}>{o.text}</button
        >
      {/if}
    {/each}
  </div>
  {@render source()}
{:else if q.type === 'cloze'}
  {@render how()}
  {#if sentence}
    <Marked text={sentence} {quran} />
    {@render source()}
  {/if}
  {@render blanksIn(bankBlank)}
  <div class="bank" dir={dirOf(text)}>
    {#each words as w, i}
      <button class="chip" disabled={answered} aria-pressed={placed.includes(i)} dir="auto" onclick={() => place(i)}>{term(w)}</button>
    {/each}
  </div>
  {#if !answered}
    <button class="button" disabled={placed.includes(null)} onclick={checkBank}>{ui.check}</button>
  {/if}
{:else}
  {@render how()}
  <form onsubmit={checkInput}>
    {@render blanksIn(typedBlank)}
    <input
      id={inputId}
      bind:value={typed}
      readonly={answered}
      dir="rtl"
      lang="ar"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="done"
      placeholder={ui.typeHere}
      aria-label={ui.typeHere}
    />
    {#if !answered}
      <button class="button" type="submit" disabled={!typed.trim()}>{ui.check}</button>
      <button class="skip" type="button" onclick={() => finish(false, () => blanks[0]!.accepted[0]!)}>{ui.dontKnow}</button>
    {/if}
  </form>
{/if}

<style>
  h2 {
    white-space: pre-line;
    font-size: 1.1875rem;
    font-weight: 600;
    line-height: 1.8;
    margin-bottom: 0.75rem;
  }

  .options {
    display: grid;
    gap: 0.625rem;
  }
  .gap {
    margin-top: 1.25rem;
  }
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    width: 100%;
    min-height: 3.5rem;
    padding: 0.6rem 1rem;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
    font-size: 1.125rem;
  }

  .find {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
    font: 400 2.1rem/1.75 var(--naskh);
  }
  .find button {
    padding: 0 0.4em;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
  }

  .about {
    padding: 0 0.4em;
    text-decoration: underline;
    text-decoration-thickness: 3px;
    text-underline-offset: 0.45em;
  }
  .source {
    margin-top: 0.6rem;
    color: var(--muted);
    font-size: 0.9375rem;
  }

  .blanks {
    font-size: 1.3125rem;
    line-height: 2.5;
    white-space: pre-line;
  }
  .blank {
    display: inline-block;
    min-width: 4.5rem;
    min-height: 2.6rem;
    margin-inline: 0.2rem;
    padding: 0 0.6rem;
    border-radius: 0.5rem;
    background: var(--tint);
    box-shadow: inset 0 -2px 0 var(--control);
    line-height: 2.6rem;
    text-align: center;
    vertical-align: middle;
  }
  .full {
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--ink);
  }
  .next {
    box-shadow: inset 0 0 0 3px var(--ink);
  }
  .bank {
    display: flex;
    flex-wrap: wrap;
    gap: 0.625rem;
    margin: 1.75rem 0;
  }
  .chip {
    min-height: 3rem;
    padding: 0.25rem 1.1rem;
    border-radius: 0.75rem;
    background: var(--raised);
    box-shadow: inset 0 0 0 1.5px var(--control);
    font-size: 1.1875rem;
  }
  .chip[aria-pressed='true'] {
    background: none;
    box-shadow: inset 0 0 0 1.5px var(--line);
    color: transparent;
  }

  input {
    width: 100%;
    min-height: 3.5rem;
    margin: 1.5rem 0 1rem;
    padding: 0.5rem 1rem;
    border: 1.5px solid var(--control);
    border-radius: 0.75rem;
    background: var(--raised);
    font-size: 1.1875rem;
  }
  input::placeholder {
    color: var(--muted);
    font-size: 1rem;
  }
  .skip {
    display: block;
    width: 100%;
    min-height: 3rem;
    margin-top: 0.25rem;
    text-align: center;
    color: var(--muted);
  }

  /* After the class rules above, so the result always shows. */
  .right.right {
    background: var(--right-tint);
    box-shadow: inset 0 0 0 2px var(--right);
    color: var(--right);
  }
  .wrong.wrong {
    background: var(--wrong-tint);
    box-shadow: inset 0 0 0 2px var(--wrong);
    color: var(--wrong);
  }
</style>
