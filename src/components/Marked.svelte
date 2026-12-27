<script lang="ts">
  /** A sentence with the word asked about underlined, or a gap for `*...*`. */
  import { marked } from '../lib/text';
  let { text, quran = false }: { text: string; quran?: boolean } = $props();
</script>

<p class="sentence" lang="ar" dir="rtl">
  {#if quran}﴿{/if}{#each marked(text) as run}{#if run.mark && run.text === '...'}<span class="gap">&nbsp;</span
      >{:else if run.mark}<mark>{run.text}</mark>{:else}{run.text}{/if}{/each}{#if quran}﴾{/if}
</p>

<style>
  .sentence {
    font: 400 var(--naskh-sentence)/1.95 var(--naskh);
  }
  mark {
    background: none;
    color: inherit;
    border-bottom: 3px solid currentColor;
  }
  .gap {
    display: inline-block;
    width: 3.2em;
    line-height: 1.1;
    border-bottom: 3px solid var(--control);
  }
</style>
