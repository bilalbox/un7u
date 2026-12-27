<script lang="ts">
  /** Shows the page in the help language and back. Only for learners in Arabic who chose one. */
  import { helpLocale, shownLocale, switchLocale } from '../lib/display.svelte';
  import { ui } from '../ui';

  const help = $derived(helpLocale());
  const helping = $derived(shownLocale() === help);
</script>

{#if help}
  <button onclick={switchLocale} aria-keyshortcuts="Alt+L" title="Alt+L">
    <span lang={helping ? 'ar' : help}>{helping ? 'ع' : help.toUpperCase()}</span>
    <span class="visually-hidden">{helping ? ui.helpBack : ui.helpShow[help]}</span>
  </button>
{/if}

<style>
  button {
    position: relative;
    flex: none;
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding-inline: 0.5rem;
    border-radius: 0.75rem;
    box-shadow: inset 0 0 0 1.5px var(--control);
    font-size: var(--text-body);
    font-weight: 600;
    line-height: 1.5;
    text-align: center;
  }
</style>
