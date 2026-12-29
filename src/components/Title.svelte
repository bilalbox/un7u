<script lang="ts">
  /**
   * The title of a screen, a section, a lesson or a mode: Arabic first in every language, and
   * in another language what it means, smaller and muted, below it (`inline`: in brackets after
   * it, for a title inside a sentence). See "Titles" in the README.
   */
  import { shownLocale } from '../lib/display.svelte';
  import type { TitlePair } from '../ui';
  import Mixed from './Mixed.svelte';

  let { title, inline = false }: { title: TitlePair; inline?: boolean } = $props();
</script>

{#if inline}
  <bdi lang="ar" dir="rtl"><Mixed text={title.ar} dir="rtl" /></bdi>{#if title.gloss}{' '}<bdi class="gloss" lang={shownLocale()} dir="ltr">(<Mixed text={title.gloss} dir="ltr" />)</bdi>{/if}
{:else}
  <span class="pair"><span class="line"><bdi lang="ar" dir="rtl"><Mixed text={title.ar} dir="rtl" /></bdi></span>{#if title.gloss}{' '}<span class="line gloss"><bdi lang={shownLocale()} dir="ltr"><Mixed text={title.gloss} dir="ltr" /></bdi></span>{/if}</span>
{/if}

<style>
  /* Beside the marker of a `summary`, and as wide as what it says elsewhere. */
  .pair {
    display: inline-block;
    max-width: 100%;
    vertical-align: top;
  }
  .line {
    display: block;
  }
  .gloss {
    color: var(--muted);
    font-family: var(--sans);
    font-weight: 400;
  }
  .line.gloss {
    font-size: var(--gloss-size, var(--text-small));
    line-height: 1.45;
  }
  /* Marks below the letters, as in وَفَاعِلٍ, reach under the line. */
  .line:has(:global(.word)) + .gloss {
    margin-top: 0.4em;
  }
  /* On a filled button the muted colour is too dark to read. */
  :global(.button) .gloss {
    color: inherit;
  }
</style>
