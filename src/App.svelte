<script lang="ts">
  import { getLesson } from './content';
  import { applyUpdate, pwa } from './lib/pwa.svelte';
  import { route } from './lib/router.svelte';
  import { announcedLocale, helpLocale, persistSettings, settings, shownLocale, switchLocale } from './lib/display.svelte';
  import Drills from './screens/Drills.svelte';
  import Examples from './screens/Examples.svelte';
  import Home from './screens/Home.svelte';
  import Lesson from './screens/Lesson.svelte';
  import Quiz from './screens/Quiz.svelte';
  import Settings from './screens/Settings.svelte';
  import Words from './screens/Words.svelte';
  import { arrive } from './lib/focus';
  import { LANGUAGE_NAMES, ui } from './ui';
  import { screenTitle } from './ui/title';

  /** A theme chosen by a page that embeds the app; followed while ours is "auto". */
  const outerTheme = document.documentElement.dataset['theme'];

  /** The bars of the browser, by the device's theme. */
  const barColours = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((meta) => ({
    meta,
    own: meta.content,
  }));

  $effect.pre(() => {
    const root = document.documentElement;
    const theme = settings.theme === 'auto' ? outerTheme : settings.theme;
    if (theme) root.dataset['theme'] = theme;
    else delete root.dataset['theme'];
    // A theme that was chosen holds for the browser's bars too, whatever the device's is.
    const ground = theme && getComputedStyle(root).getPropertyValue('--ground').trim();
    for (const { meta, own } of barColours) meta.content = ground || own;
    const lang = shownLocale();
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    root.dataset['size'] = String(settings.size);
    // Track all persisted setting fields and save through the Storage seam.
    void [settings.locale, settings.localeChosen, settings.help, settings.harakat, settings.terms];
    persistSettings();
  });

  const at = $derived(route());
  /** Alt+L, by the key's place, so that it works on an Arabic keyboard and while typing an answer. */
  function onkeydown(event: KeyboardEvent) {
    if (event.code !== 'KeyL' || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !helpLocale()) return;
    event.preventDefault();
    if (!event.repeat) switchLocale();
  }

  const lesson = $derived('id' in at ? getLesson(at.id) : undefined);

  $effect(() => {
    document.title = screenTitle(at, lesson);
  });
</script>

<svelte:window {onkeydown} />

{const announced = $derived(announcedLocale())}
<p class="visually-hidden" role="status" lang={announced}>{announced ? LANGUAGE_NAMES[announced] : ''}</p>

{#if pwa.updateReady && at.name === 'home'}
  <div class="update" role="status">
    <span>{ui.update}</span>
    <button onclick={applyUpdate}>{ui.updateNow}</button>
  </div>
{/if}

{#key at}
  {#if at.name === 'home'}
    <Home />
  {:else if at.name === 'options'}
    <Settings />
  {:else if at.name === 'drills'}
    <Drills />
  {:else if at.name === 'drill'}
    <Quiz mode={{ kind: 'drill', collection: at.collection }} />
  {:else if at.name === 'try'}
    <Quiz mode={{ kind: 'free', from: at.from, query: at.query }} />
  {:else if at.name === 'examples'}
    <Examples initialQuery={at.query} />
  {:else if at.name === 'practice'}
    <Quiz mode={{ kind: 'practice', query: at.query }} />
  {:else if at.name === 'review'}
    <Quiz mode={{ kind: 'review' }} />
  {:else if at.name === 'words'}
    <Words />
  {:else if at.name === 'words-review'}
    <Words review />
  {:else if !lesson}
    <main class="page">
      <h1 tabindex="-1" {@attach arrive}>{ui.notFound}</h1>
      <a class="button" href="#home">{ui.home}</a>
    </main>
  {:else if at.name === 'lesson'}
    <Lesson {lesson} />
  {:else if at.name === 'lesson-drill'}
    <Quiz mode={{ kind: 'lesson-drill', lesson }} />
  {:else}
    <Quiz mode={{ kind: 'lesson', lesson }} />
  {/if}
{/key}

<style>
  h1 {
    margin-bottom: 1rem;
    font-size: var(--text-title);
    font-weight: 600;
  }
  .update {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 1.25rem;
    background: var(--ink);
    color: var(--on-ink);
  }
  .update button {
    min-height: 2.75rem;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 0.3em;
  }
</style>
