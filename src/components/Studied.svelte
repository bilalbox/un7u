<script lang="ts">
  /**
   * Arabic text in a line of the interface. Words written with their vowels, and vowel
   * marks shown by themselves, are set in the face of what is studied: in the interface
   * face the marks are too small to tell apart, and WebKit on Linux misplaces them.
   */
  import { studied } from '../lib/text';
  let { text, around = 'rtl' }: { text: string; around?: 'rtl' | 'ltr' } = $props();
</script>

{#each studied(text, around) as run}{#if run.studied}<span class={run.studied}>{run.text}</span>{:else}{run.text}{/if}{/each}

<style>
  /* No line height of their own, so that they never push lines apart. */
  span {
    font-family: var(--naskh);
    /* 1em where the text around it is set in the same face already. */
    font-size: var(--studied-size, 1.2em);
    line-height: 0;
  }
  .mark {
    font-size: 1.6em;
    font-weight: 700;
  }
</style>
