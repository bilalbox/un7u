<script lang="ts">
  import { dirOf } from '../lib/text';
  import Mixed from './Mixed.svelte';
  let { text }: { text: string } = $props();
  // One direction for all lines, so that an Arabic-only line keeps to the same margin.
  const dir = $derived(dirOf(text));
</script>

{#each text.split('\n') as line}
  <p {dir}><Mixed text={line} {dir} /></p>
{/each}

<style>
  p + p {
    margin-top: 0.7em;
  }
</style>
