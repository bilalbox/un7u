<script lang="ts">
  import { getLesson } from './content';
  import { applyUpdate, pwa } from './lib/pwa.svelte';
  import { route } from './lib/router.svelte';
  import { applySettings } from './lib/settings.svelte';
  import Drills from './screens/Drills.svelte';
  import Examples from './screens/Examples.svelte';
  import Home from './screens/Home.svelte';
  import Lesson from './screens/Lesson.svelte';
  import Quiz from './screens/Quiz.svelte';
  import Settings from './screens/Settings.svelte';
  import { ui } from './ui';

  $effect.pre(applySettings);

  const at = $derived(route());
  const lesson = $derived('id' in at ? getLesson(at.id) : undefined);
</script>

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
    <Quiz drill={at.collection} />
  {:else if at.name === 'try'}
    <Quiz free={at.from} />
  {:else if at.name === 'examples'}
    <Examples />
  {:else if at.name === 'practice'}
    <Quiz practice />
  {:else if at.name === 'review'}
    <Quiz />
  {:else if !lesson}
    <main class="page">
      <p>{ui.notFound}</p>
      <a class="button" href="#home">{ui.home}</a>
    </main>
  {:else if at.name === 'lesson'}
    <Lesson {lesson} />
  {:else}
    <Quiz {lesson} />
  {/if}
{/key}

<style>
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
