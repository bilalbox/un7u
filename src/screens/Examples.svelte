<script lang="ts">
  import { untrack } from 'svelte';
  import Example from '../components/Example.svelte';
  import Loading from '../components/Loading.svelte';
  import Mixed from '../components/Mixed.svelte';
  import ScreenHeader from '../components/ScreenHeader.svelte';
  import Title from '../components/Title.svelte';
  import { helpLocale, pageLocales, shownLocale, term } from '../lib/display.svelte';
  import { loadIndex, loadPassageIndex, searchCorpus } from '../lib/examples';
  import { resolveGlossary, searchGlossary } from '../lib/glossary';
  import { progress } from '../lib/progress.svelte';
  import { href } from '../lib/route';
  import { go, replaceHash } from '../lib/router.svelte';
  import { isKnown } from '../lib/words';
  import { digits, lessonTitle, ui, uiTitle } from '../ui';

  let { initialQuery = '' }: { initialQuery?: string } = $props();

  const snap = $derived(progress.snapshot());

  /** Terms to start from, for learners without an Arabic keyboard. */
  const TERMS = ['فاعل', 'مفعول به', 'مبتدأ', 'مضاف إليه', 'نعت', 'حال', 'مخفوض', 'مجزوم'];
  const PAGE = 20;

  let attempt = $state(0);
  const data = $derived.by(() => {
    void attempt;
    const wanted = pageLocales();
    return Promise.all([loadIndex(...wanted), loadPassageIndex(...wanted)]);
  });
  let query = $state(untrack(() => initialQuery));
  let limit = $state(PAGE);
  let passageLimit = $state(PAGE);
  /** Results that are open; the rest draw nothing. */
  let open = $state<Record<string, boolean>>({});
  const asked = $derived(query.trim());
  const matchedTerms = $derived(asked ? searchGlossary(asked, shownLocale()) : []);

  function look(next: string) {
    query = next;
    limit = passageLimit = PAGE;
    replaceHash({ name: 'examples', query: next });
  }

  function tryPassages() {
    go({ name: 'try', from: 'found', query: asked });
  }

  function practise(filtered: boolean) {
    go({ name: 'practice', query: filtered ? asked : '' });
  }
</script>

<main class="page">
  <ScreenHeader>
    {#snippet title()}<Title title={uiTitle((s) => s.examples)} />{/snippet}
  </ScreenHeader>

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
      bind:value={() => query, look}
    />
    <div class="terms" lang="ar">
      {#each TERMS as t}
        <button aria-pressed={asked === term(t)} onclick={() => look(asked === term(t) ? '' : term(t))}>{term(t)}</button>
      {/each}
    </div>
  </search>

  {#if matchedTerms.length}
    <section class="glossary-hits" lang={shownLocale()} dir="ltr" aria-label={ui.lessonTerms}>
      <h2><Title title={uiTitle((s) => s.lessonTerms)} /></h2>
      <dl>
        {#each matchedTerms as hit (hit.term)}
          <dt lang="ar" dir="rtl">{term(hit.term)}</dt>
          <dd><Mixed text={hit.definition} /></dd>
        {/each}
      </dl>
    </section>
  {/if}

  {#await data}
    {#if asked}<Loading />{/if}
  {:then [all, allPassages]}
    {const result = $derived(searchCorpus(query, { examples: all, passages: allPassages, locale: shownLocale(), progress }))}
    {const found = $derived(result.examples)}
    {const passages = $derived(result.passages)}
    {const totalFound = $derived(found.length + passages.length)}
    <p class="count" role="status">{asked ? (totalFound ? ui.found(digits(totalFound)) : ui.foundNone) : ''}</p>

    {#if result.practiceKeys.length}
      <button class="button" onclick={() => practise(Boolean(asked))}>{asked ? ui.practiseFound : ui.practiseAll}</button>
    {/if}
    {#if asked && result.practiceKeys.length < result.practiceableCount}<p class="note">{result.practiceKeys.length ? ui.practiseSome : ui.practiseNone}</p>{/if}

    <ul>
      {#each found.slice(0, limit) as { key, lesson, example, texts } (key)}
        {const { content, locale } = $derived(texts[shownLocale()]!)}
        {const lessonGlossary = $derived(resolveGlossary(lesson, locale, content.glossary))}
        {const closed = $derived(progress.closedBy(key))}
        <li>
          <details bind:open={() => open[key] ?? false, (v) => (open[key] = v)}>
            <!-- Nothing here says why a sentence was found: that would answer a question about it. -->
            <summary>
              <span class="sentence" lang="ar" dir="rtl">{example.words.map((w) => w.text).join(' ')}</span>
              <span class="from">{ui.inLesson} <Title title={lessonTitle(lesson)} inline /></span>
            </summary>
            {#if open[key]}
              <div class="inside">
                {#if closed}
                  <p class="note">{ui.askedInQuiz} <a href={href({ name: 'lesson', id: closed.id })}><Title title={lessonTitle(closed)} inline /></a></p>
                {:else}
                  <p class="try">{ui.tryFirst}</p>
                  <Example
                    {example}
                    glosses={content.glosses?.[example.id]}
                    translation={content.translations?.[example.id]}
                    glossary={lessonGlossary}
                    known={example.words.map((w) => isKnown(lesson, w.text, snap.words))}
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
      {#if result.hasTryablePassages}<button class="button quiet" onclick={tryPassages}>{ui.tryFound}</button>{/if}
      <ul>
        {#each passages.slice(0, passageLimit) as { key, collection, passage, translations } (key)}
          {const closed = $derived(progress.closedBy(key))}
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
                    <p class="note">{ui.askedInQuiz} <a href={href({ name: 'lesson', id: closed.id })}><Title title={lessonTitle(closed)} inline /></a></p>
                  {:else}
                    <p class="try">{ui.tryFirst}</p>
                    <Example
                      example={{ words: passage.words }}
                      translation={translations?.[shownLocale()]}
                      glossLang={shownLocale()}
                      missing={passage.words.map((w) => progress.missingFor(w))}
                      closed
                    />
                  {/if}
                </div>
              {/if}
            </details>
          </li>
        {/each}
      </ul>
      {#if passages.length > passageLimit}<button class="button quiet" onclick={() => (passageLimit += PAGE)}>{ui.showMore}</button>{/if}
    {/if}
  {:catch}
    <p class="note">{ui.loadFailed}</p>
    <button class="button" onclick={() => attempt++}>{ui.tryAgain}</button>
  {/await}
</main>

<style>
  h2 {
    margin: 2rem 0 0.75rem;
    font-size: var(--text-lead);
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
    font-size: var(--text-lead);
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
  .glossary-hits {
    margin-top: 1.25rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    background: var(--raised);
  }
  .glossary-hits h2 {
    margin: 0 0 0.5rem;
    font-size: var(--text-small);
    font-weight: 600;
    color: var(--muted);
  }
  .glossary-hits dl {
    display: grid;
    grid-template-columns: fit-content(38%) 1fr;
    gap: 0.5rem 1rem;
    margin: 0;
    font: 400 var(--text-body)/1.55 var(--sans);
  }
  .glossary-hits dt {
    font: 700 var(--naskh-term)/1.5 var(--naskh);
  }
  .glossary-hits dd {
    margin: 0;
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
    font-size: var(--text-small);
  }
  .note + .button {
    margin-top: 1rem;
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
    font: 400 var(--naskh-verse)/1.9 var(--naskh);
  }
  :global(:root[dir='ltr']) .sentence {
    text-align: left;
  }
  .from {
    color: var(--muted);
    font-size: var(--text-small);
  }
  .inside {
    padding-bottom: 1.25rem;
  }
  .try {
    font-weight: 600;
  }
</style>
