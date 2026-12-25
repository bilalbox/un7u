<script lang="ts">
  /**
   * Text that may mix Arabic with another language. Every Arabic run is set apart
   * so that it reads right to left without disturbing the words around it.
   */
  import { term } from '../lib/terms';
  import { dirOf, mixed } from '../lib/text';
  let { text, dir = dirOf(text) }: { text: string; dir?: 'rtl' | 'ltr' } = $props();
</script>

{#snippet runs(list: { text: string; bold: boolean }[])}
  {#each list as run}{#if run.bold}<b>{run.text}</b>{:else}{run.text}{/if}{/each}
{/snippet}

{#each mixed(term(text), dir) as part}{#if part.arabic}<bdi lang="ar" dir="rtl">{@render runs(part.runs)}</bdi
    >{:else}{@render runs(part.runs)}{/if}{/each}
