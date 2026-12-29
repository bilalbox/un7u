<script lang="ts">
  import { report } from '../lib/report.svelte';

  /**
   * Tells the report link what is on the screen, and how much room a panel pinned to the bottom needs.
   * A component, so that a template can name values that exist only inside `{#await}`.
   */
  let { about, clearance = 0 }: { about: string | null; clearance?: number } = $props();

  $effect(() => {
    report.about = about;
    report.clearance = clearance;
    return () => {
      report.about = null;
      report.clearance = 0;
    };
  });
</script>
