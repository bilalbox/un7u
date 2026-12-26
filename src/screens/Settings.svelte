<script lang="ts">
  import { locales } from '../content';
  import samples from '../content/samples.json';
  import Mixed from '../components/Mixed.svelte';
  import HelpToggle from '../components/HelpToggle.svelte';
  import Icon from '../components/Icon.svelte';
  import Signed from '../components/Signed.svelte';
  import { storageWorks } from '../lib/db';
  import type { State } from '../lib/irab';
  import { exportProgress, importProgress, resetProgress } from '../lib/progress.svelte';
  import { pwa } from '../lib/pwa.svelte';
  import { chooseHelp, chooseLocale, helpLocale, settings, type Help } from '../lib/settings.svelte';
  import { term } from '../lib/terms';
  import { LANGUAGE_NAMES, ui } from '../ui';

  const states: State[] = ['raf', 'nasb', 'khafd', 'jazm'];
  /** What a colour is on when the word has no sign to colour. */
  const unsigned = ['place', 'dropped', 'implied'] as const;

  /** The single-file build may run in a frame that blocks downloads. */
  const canExport = import.meta.env.MODE !== 'single';

  let message = $state<'imported' | 'importFailed'>();
  let confirming = $state(false);
  let picker = $state<HTMLInputElement>();

  function save() {
    const url = URL.createObjectURL(new Blob([exportProgress()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'nahw-progress.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function restore() {
    const file = picker?.files?.[0];
    if (!file) return;
    message = (await importProgress(await file.text())) ? 'imported' : 'importFailed';
    picker!.value = '';
  }

  async function reset() {
    await resetProgress();
    confirming = false;
  }
</script>

{#snippet choice(legend: string, options: [string, string][], value: string, set: (v: string) => void)}
  <fieldset>
    <legend><Mixed text={legend} /></legend>
    <div class="row">
      {#each options as [key, label]}
        <button aria-pressed={key === value} onclick={() => set(key)}>{label}</button>
      {/each}
    </div>
  </fieldset>
{/snippet}

<main class="page">
  <header class={[helpLocale() && 'pinned']} dir={helpLocale() ? 'rtl' : undefined}>
    <a href="#home" aria-label={ui.home}><Icon name="close" /></a>
    <h1><bdi>{ui.settings}</bdi></h1>
    <HelpToggle />
  </header>

  {#if locales.length > 1}
    {@render choice(ui.language, locales.map((l) => [l, LANGUAGE_NAMES[l]]), settings.locale, (v) => chooseLocale(v as typeof settings.locale))}
    {#if settings.locale === 'ar'}
      {@render choice(ui.help, [['none', ui.helpNone], ...locales.filter((l) => l !== 'ar').map((l): [string, string] => [l, LANGUAGE_NAMES[l]])], settings.help, (v) => chooseHelp(v as Help))}
      <p class="under"><Mixed text={ui.helpNote} /></p>
    {/if}
  {/if}
  {@render choice(ui.theme, Object.entries(ui.themes), settings.theme, (v) => (settings.theme = v as typeof settings.theme))}
  {@render choice(ui.textSize, ui.sizes.map((s, i) => [String(i), s]), String(settings.size), (v) => (settings.size = Number(v) as typeof settings.size))}
  {@render choice(ui.harakat, Object.entries(ui.harakatChoices), settings.harakat, (v) => (settings.harakat = v as typeof settings.harakat))}
  <p class="under">{ui.harakatNote}</p>
  {@render choice(ui.terms, Object.entries(ui.termChoices), settings.terms, (v) => (settings.terms = v as typeof settings.terms))}
  <p class="under"><Mixed text={ui.termsNote} raw /></p>

  <section>
    <h2><Mixed text={ui.marks} /></h2>
    <dl>
      {#each samples.cases as word, i}
        <div>
          <dt><Signed {word} /></dt>
          <dd>{term(ui.states[states[i]!])}</dd>
        </div>
      {/each}
    </dl>
    <p><Mixed text={ui.signsNote} /></p>
    <dl class="unsigned">
      {#each unsigned as kind}
        <dt><Signed word={samples[kind]} /></dt>
        <dd><Mixed text={ui.signsKey[kind]} /></dd>
      {/each}
    </dl>
  </section>

  <section>
    <h2>{ui.offline}</h2>
    <p>{pwa.offlineReady ? ui.offlineYes : ui.offlineNo}</p>
  </section>

  <section>
    <h2>{ui.sources}</h2>
    <p><Mixed text={ui.sourcesNote} /></p>
  </section>

  <section>
    <h2>{ui.progress}</h2>
    {#if !storageWorks}<p>{ui.progressMemory}</p>{:else if canExport}<p>{ui.progressNote}</p>{/if}
    <div class="stack">
      {#if canExport}
        <button class="button quiet" onclick={save}>{ui.export}</button>
        <button class="button quiet" onclick={() => picker?.click()}>{ui.import}</button>
        <input bind:this={picker} type="file" accept="application/json,.json" hidden onchange={restore} />
        <p role="status">{message ? ui[message] : ''}</p>
      {/if}
      {#if confirming}
        <p>{ui.resetSure}</p>
        <div class="row">
          <button onclick={reset}>{ui.resetYes}</button>
          <button onclick={() => (confirming = false)}>{ui.cancel}</button>
        </div>
      {:else}
        <button class="danger" onclick={() => (confirming = true)}>{ui.reset}</button>
      {/if}
    </div>
  </section>
</main>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 1.25rem;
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
  h2,
  legend {
    padding: 0;
    font-size: 1.0625rem;
    font-weight: 600;
    margin-bottom: 0.5rem;
  }
  fieldset {
    margin: 0 0 1.75rem;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  .under {
    margin: -1rem 0 1.75rem;
    color: var(--muted);
    font-size: 0.9375rem;
  }
  section {
    padding: 1.25rem 0;
    border-top: 1px solid var(--line);
  }
  section p {
    color: var(--muted);
  }
  .row {
    display: flex;
    gap: 0.5rem;
  }
  .row button {
    flex: 1;
    min-height: 3rem;
    padding: 0.25rem 0.5rem;
    border-radius: 0.75rem;
    box-shadow: inset 0 0 0 1.5px var(--control);
    text-align: center;
  }
  .row button[aria-pressed='true'] {
    background: var(--ink);
    color: var(--on-ink);
    box-shadow: none;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    margin: 0 0 0.75rem;
  }
  dt {
    font: 400 2rem/2 var(--naskh);
  }
  dd {
    margin: 0;
  }
  .unsigned {
    grid-template-columns: auto 1fr;
    gap: 0 1.25rem;
    align-items: center;
    margin: 0.5rem 0 0;
  }
  .unsigned dd {
    color: var(--muted);
    line-height: 1.6;
  }
  .stack {
    display: grid;
    gap: 0.625rem;
    margin-top: 1rem;
  }
  .danger {
    min-height: 3rem;
    text-align: center;
    color: var(--wrong);
  }
  [role='status']:empty {
    display: none;
  }
</style>
