<script lang="ts">
  import Example from '../components/Example.svelte';
  import HelpToggle from '../components/HelpToggle.svelte';
  import Icon from '../components/Icon.svelte';
  import Mixed from '../components/Mixed.svelte';
  import { loadIndex, passageIndex, search, searchExamples } from '../lib/examples.svelte';
  import { canPractise, closedBy, missingFor } from '../lib/progress.svelte';
  import { go } from '../lib/router.svelte';
  import { helpLocale, pageLocales, shownLocale } from '../lib/settings.svelte';
  import { term } from '../lib/terms';
  import { isKnown } from '../lib/words.svelte';
  import { digits, ui } from '../ui';

  /** Terms to start from, for learners without an Arabic keyboard. */
  const TERMS = ['فاعل', 'مفعول به', 'مبتدأ', 'مضاف إليه', 'نعت', 'حال', 'مخفوض', 'مجزوم'];
  const PAGE = 20;

  const index = $derived(loadIndex(...pageLocales()));
  let limit = $state(PAGE);
  let passageLimit = $state(PAGE);
  /** Results that are open; the rest draw nothing. */
  let open = $state<Record<string, boolean>>({});
  const asked = $derived(search.query.trim());

  const passages = $derived(asked ? searchExamples(passageIndex, asked) : []);

  function look(query: string) {
    search.query = query;
    limit = passageLimit = PAGE;
  }

  function tryPassages() {
    search.passages = passages.filter((p) => !closedBy(p.key)).map((p) => p.passage.id);
    go('try-found');
  }

  function practise(keys: string[] | null) {
    search.practise = keys;
    go('practice');
  }
</script>

<main class="page">
  <header class={[helpLocale() && 'pinned']} dir={helpLocale() ? 'rtl' : undefined}>
    <a href="#home" aria-label={ui.home}><Icon name="close" /></a>
    <h1><bdi>{ui.examples}</bdi></h1>
    <HelpToggle />
  </header>

  <search>
    <label for="query"><Mixed text={ui.searchLabel(!!helpLocale())} /></label>
    <input
      id="query"
      type="search"
      dir="auto"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="search"
      bind:value={() => search.query, look}
    />
    <div class="terms" lang="ar">
      {#each TERMS as t}
        <button aria-pressed={asked === term(t)} onclick={() => look(asked === term(t) ? '' : term(t))}>{term(t)}</button>
      {/each}
    </div>
  </search>

  {#await index then all}
    {const found = $derived(asked ? searchExamples(all, asked) : [])}
    {const pool = $derived((asked ? found : all).filter((e) => canPractise(e.lesson, e.example)))}
    <p class="count" role="status">{asked ? (found.length + passages.length ? ui.found(digits(found.length + passages.length)) : ui.foundNone) : ''}</p>

    {#if pool.length}
      <button class="button" onclick={() => practise(asked ? pool.map((e) => e.key) : null)}>{asked ? ui.practiseFound : ui.practiseAll}</button>
    {/if}
    {#if asked && pool.length < found.length}<p class="note">{pool.length ? ui.practiseSome : ui.practiseNone}</p>{/if}

    <ul>
      {#each found.slice(0, limit) as { key, lesson, example, texts } (key)}
        {const { content, locale } = $derived(texts[shownLocale()]!)}
        {const closed = $derived(closedBy(key))}
        <li>
          <details bind:open={() => open[key] ?? false, (v) => (open[key] = v)}>
            <!-- Nothing here says why a sentence was found: that would answer a question about it. -->
            <summary>
              <span class="sentence" lang="ar" dir="rtl">{example.words.map((w) => w.text).join(' ')}</span>
              <span class="from">{ui.inLesson} <bdi lang="ar" dir="rtl">{term(lesson.title)}</bdi></span>
            </summary>
            {#if open[key]}
              <div class="inside">
                {#if closed}
                  <p class="note">{ui.askedInQuiz} <a lang="ar" dir="rtl" href="#lesson-{closed.id}">{term(closed.title)}</a></p>
                {:else}
                  <p class="try">{ui.tryFirst}</p>
                  <Example
                    {example}
                    glosses={content.glosses?.[example.id]}
                    translation={content.translations?.[example.id]}
                    glossary={content.glossary}
                    known={example.words.map((w) => isKnown(lesson, w.text))}
                    glossLang={locale}
                    closed
                  />
                {/if}
              </div>
            {/if}
          </details>
        </li>
      {/each}
    </ul>
    {#if found.length > limit}<button class="button quiet" onclick={() => (limit += PAGE)}>{ui.showMore}</button>{/if}

    {#if passages.length}
      <h2>{ui.passagesFound(digits(passages.length))}</h2>
      {#if passages.some((p) => !closedBy(p.key))}<button class="button quiet" onclick={tryPassages}>{ui.tryFound}</button>{/if}
      <ul>
        {#each passages.slice(0, passageLimit) as { key, collection, passage } (key)}
          {const closed = $derived(closedBy(key))}
          {const said = $derived(passage.words.map((w) => w.text).join(' '))}
          <li>
            <details bind:open={() => open[key] ?? false, (v) => (open[key] = v)}>
              <summary>
                <span class="sentence" lang="ar" dir="rtl">{collection === 'quran' ? `﴿${said}﴾` : said}</span>
                <span class="from"><bdi lang="ar" dir="rtl">{passage.source}</bdi></span>
              </summary>
              {#if open[key]}
                <div class="inside">
                  {#if closed}
                    <p class="note">{ui.askedInQuiz} <a lang="ar" dir="rtl" href="#lesson-{closed.id}">{term(closed.title)}</a></p>
                  {:else}
                    <p class="try">{ui.tryFirst}</p>
                    <Example example={{ words: passage.words }} missing={passage.words.map(missingFor)} closed />
                  {/if}
                </div>
              {/if}
            </details>
          </li>
        {/each}
      </ul>
      {#if passages.length > passageLimit}<button class="button quiet" onclick={() => (passageLimit += PAGE)}>{ui.showMore}</button>{/if}
    {/if}
  {/await}
</main>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  header a {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-inline-start: -0.6rem;
  }
  h1 {
    flex: 1;
    font-size: 1.375rem;
    font-weight: 600;
  }
  h2 {
    margin: 2rem 0 0.75rem;
    font-size: 1.125rem;
    font-weight: 600;
  }
  label {
    display: block;
    margin-bottom: 0.5rem;
  }
  input {
    width: 100%;
    min-height: 3.5rem;
    padding: 0.5rem 1rem;
    border: 1.5px solid var(--control);
    border-radius: 0.75rem;
    background: var(--raised);
    font-size: 1.1875rem;
  }
  .terms {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }
  .terms button {
    min-height: 2.75rem;
    padding-inline: 0.9rem;
    border-radius: 0.75rem;
    box-shadow: inset 0 0 0 1.5px var(--control);
  }
  .terms button[aria-pressed='true'] {
    background: var(--ink);
    color: var(--on-ink);
    box-shadow: none;
  }
  .count {
    margin: 1.25rem 0 0.75rem;
    font-weight: 600;
  }
  .count:empty {
    margin-bottom: 0;
  }
  .note {
    margin-top: 0.625rem;
    color: var(--muted);
    font-size: 0.9375rem;
  }
  .note a {
    display: inline-block;
    padding-block: 0.35rem;
    color: var(--ink);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 0.35em;
  }
  ul {
    margin: 1.25rem 0;
  }
  li {
    border-top: 1px solid var(--line);
  }
  li:last-child {
    border-bottom: 1px solid var(--line);
  }
  summary {
    display: grid;
    padding: 0.5rem 0 0.75rem;
    list-style: none;
    cursor: pointer;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .sentence {
    font: 400 1.75rem/1.9 var(--naskh);
  }
  :global(:root[dir='ltr']) .sentence {
    text-align: left;
  }
  .from {
    color: var(--muted);
    font-size: 0.9375rem;
  }
  .inside {
    padding-bottom: 1.25rem;
  }
  .try {
    font-weight: 600;
  }
</style>
