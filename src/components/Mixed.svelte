<script lang="ts">
  /**
   * Text that may mix Arabic with another language. Every Arabic run is set apart
   * so that it reads right to left without disturbing the words around it.
   */
  import { term } from '../lib/display.svelte';
  import { dirOf, mixed } from '../lib/text';
  import Studied from './Studied.svelte';
  let { text, dir = dirOf(text), raw = false }: {
    text: string;
    dir?: 'rtl' | 'ltr';
    /** Leaves الخفض as it is, for text that explains the two terms. */
    raw?: boolean;
  } = $props();
</script>

{#snippet runs(list: { text: string; bold: boolean }[])}
  {#each list as run}{#if run.bold}<b>{run.text}</b>{:else}{run.text}{/if}{/each}
{/snippet}

{#snippet arabic(list: { text: string; bold: boolean }[])}
  {#each list as run}{#if run.bold}<b><Studied text={run.text} around={dir} /></b>{:else}<Studied text={run.text} around={dir} />{/if}{/each}
{/snippet}

{#each mixed(raw ? text : term(text), dir) as part}{#if part.arabic}<bdi lang="ar" dir="rtl">{@render arabic(part.runs)}</bdi
    >{:else}{@render runs(part.runs)}{/if}{/each}
