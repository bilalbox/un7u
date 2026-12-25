<script lang="ts">
  /** A word with the coloured dot of its i'rab state at its last letter. */
  import type { State } from '../lib/irab';
  let { text, state }: { text: string; state: State | null } = $props();
</script>

<span class={['dotted', state]} lang="ar" dir="rtl">{text}</span>

<style>
  .dotted {
    position: relative;
    display: inline-block;
    white-space: nowrap;
  }
  .raf {
    --c: var(--raf);
    --x: -0.28em;
    --y: 54%;
  }
  .nasb {
    --c: var(--nasb);
    --x: 0.06em;
    --y: 5%;
  }
  .khafd {
    --c: var(--khafd);
    --x: -0.2em;
    --y: 80%;
  }
  .jazm {
    --c: var(--jazm);
    --x: 0.06em;
    --y: 5%;
  }
  .dotted:is(.raf, .nasb, .khafd, .jazm)::after {
    content: '';
    position: absolute;
    inset-inline-end: var(--x);
    top: var(--y);
    width: 0.2em;
    height: 0.2em;
    border-radius: 50%;
    background: var(--c);
  }
  .dotted.jazm::after {
    background: none;
    border: 0.055em solid var(--c);
  }
</style>
