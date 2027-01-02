<script lang="ts">
  import { devicePixelRatio, innerHeight, innerWidth } from 'svelte/reactivity/window';
  import { tick } from 'svelte';
  import { locales } from '../content';
  import samples from '../content/samples.json';
  import Mixed from '../components/Mixed.svelte';
  import ScreenHeader from '../components/ScreenHeader.svelte';
  import Signed from '../components/Signed.svelte';
  import Title from '../components/Title.svelte';
  import { chooseHelp, chooseLocale, settings, shownLocale, updateSettings, type Help } from '../lib/display.svelte';
  import type { State } from '../lib/irab';
  import { progress } from '../lib/progress.svelte';
  import { applyUpdate, checkForUpdate, pwa } from '../lib/pwa.svelte';
  import { REPORT_EMAIL, reportHref } from '../lib/report';
  import { langOf } from '../lib/text';
  import { LANGUAGE_NAMES, stringsFor, ui, uiTitle } from '../ui';

  const states: State[] = ['raf', 'nasb', 'khafd', 'jazm'];
  /** What a colour is on when the word has no sign to colour. */
  const unsigned = ['place', 'dropped', 'implied'] as const;

  /** The single-file build may run in a frame that blocks downloads. */
  const canExport = import.meta.env.MODE !== 'single';

  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

  const updateOffered = $derived(pwa.update === 'ready' || pwa.update === 'applying');
  const updateBusy = $derived(['checking', 'downloading', 'applying'].includes(pwa.update));
  const windowSize = $derived(
    innerWidth.current && innerHeight.current && devicePixelRatio.current
      ? `${innerWidth.current}x${innerHeight.current} @${devicePixelRatio.current}`
      : 'unknown',
  );
  const feedbackLink = $derived(
    reportHref(
      {
        version: __APP_VERSION__,
        build: import.meta.env.MODE === 'single' ? 'single file' : 'web',
        route: { name: 'options' },
        about: null,
        settings,
        shown: shownLocale(),
        offline: pwa.offlineReady,
        saved: progress.durable,
        window: windowSize,
        browser: globalThis.navigator?.userAgent ?? 'unknown',
      },
      stringsFor(settings.locale),
      { online: globalThis.navigator?.onLine ?? true },
    ),
  );

  let message = $state<'imported' | 'importFailed' | 'resetFailed'>();
  let busy = $state(false);
  let confirming = $state(false);
  let picker = $state<HTMLInputElement>();
  let resetButton = $state<HTMLButtonElement>();
  let cancelButton = $state<HTMLButtonElement>();
  /** A chosen copy that waits for a yes before it replaces the progress here. */
  let pending = $state.raw<File>();
  let importButton = $state<HTMLButtonElement>();
  let keepButton = $state<HTMLButtonElement>();

  /** The buttons change places, so the focus goes to the one that is there now. */
  async function confirm(on: boolean) {
    confirming = on;
    if (on) pending = undefined;
    await tick();
    (on ? cancelButton : resetButton)?.focus();
  }

  function save() {
    const url = URL.createObjectURL(new Blob([progress.exportBackup()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'nahw-progress.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Opens the question about `file`, or closes it when there is none. */
  async function ask(file?: File) {
    pending = file;
    if (file) {
      confirming = false;
      message = undefined;
    }
    await tick();
    (file ? keepButton : importButton)?.focus();
  }

  function hasProgress() {
    const { lessons, overallMastery, words } = progress.snapshot();
    return overallMastery > 0 || words.size > 0 || [...lessons.values()].some((l) => l.visited);
  }

  function chosen() {
    const file = picker?.files?.[0];
    // Cleared so that the same file can be chosen again.
    if (picker) picker.value = '';
    if (!file || busy) return;
    // With nothing to lose, moving to a new device stays one step.
    void (hasProgress() ? ask(file) : restore(file));
  }

  async function replace() {
    if (!pending || busy) return;
    await restore(pending);
    await ask();
  }

  async function restore(file: File) {
    busy = true;
    try {
      if (file.size > MAX_BACKUP_BYTES) {
        message = 'importFailed';
        return;
      }
      message = (await progress.importBackup(await file.text())) ? 'imported' : 'importFailed';
    } catch {
      message = 'importFailed';
    } finally {
      busy = false;
    }
  }

  async function reset() {
    if (busy) return;
    busy = true;
    let done = false;
    try {
      await progress.reset();
      message = undefined;
      done = true;
    } catch {
      message = 'resetFailed';
    } finally {
      busy = false;
    }
    await confirm(!done);
  }
</script>

{#snippet choice(legend: string, options: [string, string][], value: string, set: (v: string) => void)}
  <fieldset>
    <legend><Mixed text={legend} /></legend>
    <div class="row">
      {#each options as [key, label]}
        <button lang={key in LANGUAGE_NAMES ? key : langOf(label)} aria-pressed={key === value} onclick={() => set(key)}>{label}</button>
      {/each}
    </div>
  </fieldset>
{/snippet}

<main class="page">
  <ScreenHeader>
    {#snippet title()}<Title title={uiTitle((s) => s.settings)} />{/snippet}
  </ScreenHeader>

  {#if locales.length > 1}
    {@render choice(ui.language, locales.map((l) => [l, LANGUAGE_NAMES[l]]), settings.locale, (v) => chooseLocale(v as typeof settings.locale))}
    {#if settings.locale === 'ar'}
      {@render choice(ui.help, [['none', ui.helpNone], ...locales.filter((l) => l !== 'ar').map((l): [string, string] => [l, LANGUAGE_NAMES[l]])], settings.help, (v) => chooseHelp(v as Help))}
      <p class="under"><Mixed text={ui.helpNote} /></p>
    {/if}
  {/if}
  {@render choice(ui.theme, Object.entries(ui.themes), settings.theme, (v) => updateSettings({ theme: v as typeof settings.theme }))}
  {@render choice(ui.textSize, ui.sizes.map((s, i) => [String(i), s]), String(settings.size), (v) => updateSettings({ size: Number(v) as typeof settings.size }))}
  {@render choice(ui.harakat, Object.entries(ui.harakatChoices), settings.harakat, (v) => updateSettings({ harakat: v as typeof settings.harakat }))}
  <p class="under">{ui.harakatNote}</p>
  {@render choice(ui.terms, Object.entries(ui.termChoices), settings.terms, (v) => updateSettings({ terms: v as typeof settings.terms }))}
  <p class="under"><Mixed text={ui.termsNote} raw /></p>

  <section>
    <h2><Mixed text={ui.marks} /></h2>
    <dl>
      {#each samples.cases as word, i}
        <div>
          <dt><Signed {word} /></dt>
          <dd><Mixed text={ui.states[states[i]!]} /></dd>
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
    <h2>{ui.progress}</h2>
    {#if !progress.durable}<p>{ui.progressMemory}</p>{:else if canExport}<p>{ui.progressNote}</p>{/if}
    <div class="stack">
      {#if canExport}
        <button class="button quiet" onclick={save}>{ui.export}</button>
        {#if pending}
          <p id="import-sure">{ui.importSure}</p>
          <div class="row" role="group" aria-labelledby="import-sure">
            <button disabled={busy} onclick={replace}>{ui.importYes}</button>
            <button bind:this={keepButton} disabled={busy} onclick={() => ask()}>{ui.cancel}</button>
          </div>
        {:else}
          <button bind:this={importButton} class="button quiet" disabled={busy} onclick={() => picker?.click()}>{ui.import}</button>
        {/if}
        <input bind:this={picker} type="file" accept="application/json,.json" hidden onchange={chosen} />
      {/if}
      <p role="status">{message ? ui[message] : ''}</p>
      {#if confirming}
        <p id="reset-sure">{ui.resetSure}</p>
        <div class="row" role="group" aria-labelledby="reset-sure">
          <button disabled={busy} onclick={reset}>{ui.resetYes}</button>
          <button bind:this={cancelButton} disabled={busy} onclick={() => confirm(false)}>{ui.cancel}</button>
        </div>
      {:else}
        <button bind:this={resetButton} class="danger" disabled={busy} onclick={() => confirm(true)}>{ui.reset}</button>
      {/if}
    </div>
  </section>

  <section class="about">
    <h2>{ui.about}</h2>
    <div class="about-row">
      <div>
        <span class="about-label">{ui.version}</span>
        <p><bdi dir="ltr">{__APP_VERSION__}</bdi></p>
        {#if pwa.update !== 'unavailable' && pwa.update !== 'idle'}
          <p role="status">{ui.updateStates[pwa.update]}</p>
        {/if}
      </div>
      {#if pwa.update !== 'unavailable'}
        <button class="button quiet" disabled={updateBusy} onclick={updateOffered ? applyUpdate : checkForUpdate}>
          {updateOffered ? ui.updateNow : ui.updateCheck}
        </button>
      {/if}
    </div>

    <div class="stack">
      <a
        class="button quiet about-link"
        href={feedbackLink.href}
        target={feedbackLink.external ? '_blank' : undefined}
        rel={feedbackLink.external ? 'noopener noreferrer' : undefined}
        title={feedbackLink.external ? undefined : REPORT_EMAIL}>{ui.feedback}</a
      >
      <p class="about-note">{ui.feedbackNote}</p>
    </div>

    <details class="sources">
      <summary>{ui.sources}</summary>
      <p><Mixed text={ui.sourcesNote} /></p>
      <p><Mixed text={ui.sourcesDrills} /></p>
    </details>

    <p class="about-privacy">{ui.privacyNote}</p>
  </section>
</main>

<style>
  h2,
  legend {
    padding: 0;
    font-size: var(--text-body);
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
    font-size: var(--text-small);
  }
  section {
    padding: 1.25rem 0;
    border-top: 1px solid var(--line);
  }
  section p {
    color: var(--muted);
  }
  section p + p {
    margin-top: 0.625rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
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
    font: 400 var(--naskh-verse)/2 var(--naskh);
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
  .about {
    display: grid;
    gap: 1rem;
  }
  .about h2 {
    margin-bottom: 0;
  }
  .about-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
  }
  .about-label {
    font-size: var(--text-small);
    font-weight: 600;
  }
  .about-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 3rem;
    text-decoration: none;
  }
  .about-note,
  .about-privacy {
    font-size: var(--text-small);
  }
  .about .stack {
    margin-top: 0;
    gap: 0.4rem;
  }
  .sources {
    border-top: 1px solid var(--line);
    padding-top: 0.875rem;
  }
  .sources summary {
    cursor: pointer;
    font-weight: 600;
    min-height: 2.75rem;
    display: list-item;
  }
  .sources p {
    margin-top: 0.5rem;
  }
</style>
