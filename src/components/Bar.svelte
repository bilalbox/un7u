<script lang="ts">
  /** A thin mastery bar. Decorative: the figure is always written beside it. */
  let { value, from = value }: {
    /** 0 to 1. */
    value: number;
    /** Where it stood before; what was gained since is coloured. */
    from?: number;
  } = $props();
</script>

<span class="track" aria-hidden="true">
  <span class="fill" style:width="{Math.min(from, value) * 100}%"></span>
  <span class="fill gained" style:width="{Math.max(0, value - from) * 100}%"></span>
</span>

<style>
  .track {
    display: flex;
    height: 0.375rem;
    border-radius: 1rem;
    background: var(--line);
    overflow: hidden;
  }
  .fill {
    background: var(--ink);
  }
  .gained {
    background: var(--right);
  }
  @media (forced-colors: active) {
    .track {
      outline: 1px solid;
    }
    .fill {
      background: CanvasText;
    }
    .gained {
      background: Highlight;
    }
  }
</style>
