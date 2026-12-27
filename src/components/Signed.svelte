<script lang="ts">
  /**
   * A word with the sign of its i'rab in the colour of its state. Solid is a sign
   * that is there; hollow is a built word or pronoun that has none and only holds
   * the place. Until the outlines are loaded the word is plain.
   */
  import type { WordInput } from '../lib/irab';
  import { shapes } from '../lib/shapes.svelte';
  import { layoutSignedWord, type Glyph } from '../lib/signed';

  let { word, shown = true }: { word: WordInput; shown?: boolean } = $props();
  const layout = $derived(layoutSignedWord(word, shapes(), shown));
</script>

{#snippet outlines(list: readonly Glyph[])}
  {#each list as g}<path d={g.path} transform="translate({g.x} {-g.y}) scale(1 -1)" />{/each}
{/snippet}

{#if layout}
  <span class="signed" lang="ar" dir="rtl">
    <!-- The text keeps its place, and is what screen readers read. -->
    <span class="text">{word.text}</span>
    <svg viewBox={layout.viewBox} style:width="{layout.widthEm}em" aria-hidden="true">
      {@render outlines(layout.plain)}
      {#each layout.coloured as part}
        {#if part.kind === 'place'}
          <g class="edge {part.state}">{@render outlines(part.glyphs)}</g>
          <g class="hollow">{@render outlines(part.glyphs)}</g>
        {:else}
          <g class="sign {part.state}">{@render outlines(part.glyphs)}</g>
        {/if}
      {/each}
      {#each layout.rings as ring}
        <circle class={[ring.kind, ring.state]} cx={ring.x} cy={-ring.y} r={layout.ringRadius} />
      {/each}
    </svg>
  </span>
{:else}
  <span class="signed" lang="ar" dir="rtl">{word.text}</span>
{/if}

<style>
  .signed {
    position: relative;
    display: inline-block;
    white-space: nowrap;
  }
  .text {
    opacity: 0;
  }
  svg {
    position: absolute;
    top: 50%;
    right: 0;
    height: 2em;
    translate: 0 -50%;
    overflow: visible;
    fill: currentColor;
    pointer-events: none;
  }
  .raf {
    --c: var(--raf);
  }
  .nasb {
    --c: var(--nasb);
  }
  .khafd {
    --c: var(--khafd);
  }
  .jazm {
    --c: var(--jazm);
  }
  .sign {
    fill: var(--c);
    stroke: light-dark(var(--c), transparent);
    stroke-width: var(--sign-edge);
    stroke-linejoin: round;
  }
  .edge {
    fill: var(--c);
    stroke: var(--c);
    stroke-width: 125;
    stroke-linejoin: round;
  }
  /* The colour behind the word, set by whatever paints that. */
  .hollow {
    fill: var(--behind, var(--ground));
  }
  circle {
    fill: none;
    stroke: var(--c);
    stroke-width: 70;
  }
  /* Seven round dots: the length of the circle is 2π × RING. */
  .implied {
    stroke-width: 80;
    stroke-linecap: round;
    stroke-dasharray: 0 125.66;
  }
  @media (forced-colors: active) {
    .hollow {
      fill: Canvas;
    }
  }
</style>
