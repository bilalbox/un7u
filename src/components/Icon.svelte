<script lang="ts">
  const paths = {
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  };
  let { name }: { name: keyof typeof paths } = $props();
</script>

<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <path d={paths[name]} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
</svg>

<style>
  svg {
    display: block;
    flex: none;
  }
</style>
