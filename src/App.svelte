<script lang="ts">
  import { appCurriculum } from './lib/curriculum';
  import ReportLink from './components/ReportLink.svelte';
  import { announcedLocale, helpLocale, settings, shownLocale, switchLocale, term } from './lib/display.svelte';
  import { arrive } from './lib/focus';
  import { applyUpdate, pwa } from './lib/pwa.svelte';
  import { HOME_ROUTE, href, routeToSessionMode } from './lib/route';
  import { route } from './lib/router.svelte';
  import Drills from './screens/Drills.svelte';
  import Examples from './screens/Examples.svelte';
  import Home from './screens/Home.svelte';
  import Lesson from './screens/Lesson.svelte';
  import NumberDrill from './screens/NumberDrill.svelte';
  import PassageDrill from './screens/PassageDrill.svelte';
  import Quiz from './screens/Quiz.svelte';
  import Settings from './screens/Settings.svelte';
  import Words from './screens/Words.svelte';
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
    const ground = theme && getComputedStyle(document.body).backgroundColor;
    for (const { meta, own } of barColours) meta.content = ground || own;
    const lang = shownLocale();
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    root.dataset['size'] = String(settings.size);
  });

  const at = $derived(route());
  /** Alt+L, by the key's place, so that it works on an Arabic keyboard and while typing an answer. */
  function onkeydown(event: KeyboardEvent) {
    if (event.code !== 'KeyL' || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !helpLocale()) return;
    event.preventDefault();
    if (!event.repeat) switchLocale();
  }

  const lesson = $derived('id' in at ? appCurriculum.getLesson(at.id) : undefined);
  const sessionMode = $derived(routeToSessionMode(at, appCurriculum.getLesson));

  $effect(() => {
    document.title = screenTitle(at, lesson, { locale: shownLocale(), term });
  });
</script>

<svelte:window {onkeydown} />

{const announced = $derived(announcedLocale())}
<p class="visually-hidden" role="status" lang={announced}>{announced ? LANGUAGE_NAMES[announced] : ''}</p>

{#if (pwa.update === 'ready' || pwa.update === 'applying') && at.name === 'home'}
  <div class="update" role="status">
    <span>{ui.update}</span>
    <button disabled={pwa.update === 'applying'} onclick={applyUpdate}>{ui.updateNow}</button>
  </div>
{/if}

{#key at}
  {#if at.name === 'home'}
    <Home />
  {:else if at.name === 'options'}
    <Settings />
  {:else if at.name === 'drills'}
    <Drills />
  {:else if at.name === 'examples'}
    <Examples initialQuery={at.query} />
  {:else if at.name === 'words'}
    <Words />
  {:else if at.name === 'words-review'}
    <Words review />
  {:else if at.name === 'lesson' && lesson}
    <Lesson {lesson} />
  {:else if at.name === 'drill' && (at.style === 'tape' || at.style === 'audit')}
    <PassageDrill style={at.style} collection={at.collection} />
  {:else if at.name === 'try' && at.from !== 'found' && (at.style === 'tape' || at.style === 'audit')}
    <PassageDrill style={at.style} collection={at.from} free />
  {:else if at.name === 'drill-numbers'}
    <NumberDrill mode="drill" />
  {:else if at.name === 'try-numbers'}
    <NumberDrill mode="free" />
  {:else if at.name === 'lesson-drill' && lesson && (at.style === 'tape' || at.style === 'audit')}
    <PassageDrill style={at.style} {lesson} />
  {:else if sessionMode}
    <Quiz mode={sessionMode} />
  {:else}
    <main class="page">
      <h1 tabindex="-1" {@attach arrive}>{ui.notFound}</h1>
      <a class="button" href={href(HOME_ROUTE)}>{ui.home}</a>
    </main>
  {/if}
{/key}

<ReportLink route={at} />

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
    gap: 0.75rem;
    padding: max(0.375rem, env(safe-area-inset-top)) var(--gutter) 0.375rem;
    background: var(--tint);
    font-size: var(--text-small);
    line-height: 1.5;
  }
  /* The banner already keeps clear of the notch. */
  .update + :global(.page) {
    padding-top: 1rem;
  }
  .update button {
    position: relative;
    flex: none;
    padding: 0.125rem 0.875rem;
    border-radius: 1rem;
    background: var(--ink);
    color: var(--on-ink);
    font-weight: 600;
  }
  /* A small button that is still easy to tap. */
  .update button::after {
    content: '';
    position: absolute;
    inset: -0.6rem;
  }
</style>
