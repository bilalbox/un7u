<script lang="ts">
  /**
   * Shared pinned RTL screen header owning the HelpToggle placement so every
   * screen stays consistent when a Help Language is active.
   */
  import type { Snippet } from 'svelte';
  import { helpLocale } from '../lib/display.svelte';
  import { arrive } from '../lib/focus';
  import { HOME_ROUTE, href, type Route } from '../lib/route';
  import { ui } from '../ui';
  import HelpToggle from './HelpToggle.svelte';
  import Icon from './Icon.svelte';

  let {
    title,
    back = HOME_ROUTE,
    gap = 'compact',
    align = 'center',
    children,
    trailing,
  }: {
    title?: Snippet;
    back?: Route;
    gap?: 'compact' | 'wide' | 'none';
    align?: 'center' | 'start';
    children?: Snippet;
    trailing?: Snippet;
  } = $props();
</script>

<header class={[helpLocale() && 'pinned', gap, align]} dir={helpLocale() ? 'rtl' : undefined}>
  {#if children}
    {@render children()}
    <HelpToggle />
    {#if trailing}{@render trailing()}{/if}
  {:else}
    <a class="back" href={href(back)} aria-label={ui.home}><Icon name="close" /></a>
    {#if title}<h1 tabindex="-1" {@attach arrive}>{@render title()}</h1>{/if}
    <HelpToggle />
  {/if}
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  header.wide {
    gap: 0.75rem;
    margin-bottom: 1.75rem;
  }
  header.none {
    justify-content: space-between;
    gap: 0;
    margin-bottom: 0;
  }
  header.start {
    align-items: start;
  }
  .back {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-inline-start: -0.6rem;
  }
  h1 {
    flex: 1;
    font-size: var(--text-title);
    font-weight: 600;
  }
</style>
