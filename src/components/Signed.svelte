<script lang="ts">
  /**
   * A word with its i'rab shown the way the learner chose: a coloured dot, or its
   * sign in the colour of its state. In colour, solid is a sign that is there;
   * hollow is a built word or pronoun that has none and only holds the place.
   */
  import type { Word } from '../content/types';
  import { stateOf, type State } from '../lib/irab';
  import { settings } from '../lib/settings.svelte';
  import { drawingOf, shapes, type Glyph } from '../lib/shapes.svelte';
  import { partsOf } from '../lib/signs';
  import Dotted from './Dotted.svelte';

  let { word, shown = true }: { word: Pick<Word, 'text' | 'irab' | 'guide'>; shown?: boolean } = $props();

  /** Units of the font to one em, and how far its baseline is below the middle of a line. */
  const EM = 2048;
  const BASELINE = 662;
  const RING = 140;
  const GAP = 250;

  const drawing = $derived(settings.marks === 'signs' ? drawingOf(word.text, shapes()) : undefined);
  const parts = $derived(shown ? partsOf(word) : []);
  const inside = (g: Glyph, p: (typeof parts)[number]) => 'from' in p && g.at >= p.from && g.at < p.to;

  const layers = $derived.by(() => {
    if (!drawing) return undefined;
    const { glyphs } = drawing;
    const coloured = parts.filter((p) => p.kind === 'sign' || p.kind === 'place');
    const rings = parts.flatMap((p): { kind: string; state: State; x: number; y: number }[] => {
      if (p.kind === 'dropped') return [{ ...p, x: Math.min(...glyphs.map((g) => g.box[0])) - RING - 90, y: 260 }];
      if (p.kind !== 'implied') return [];
      const letter = glyphs.filter((g) => inside(g, p));
      const base = letter.find((g) => g.at === p.from) ?? letter[0]!;
      const y = p.state === 'khafd' ? Math.min(...letter.map((g) => g.box[1])) - GAP : Math.max(...letter.map((g) => g.box[3])) + GAP;
      return [{ ...p, x: (base.box[0] + base.box[2]) / 2, y }];
    });
    return {
      plain: glyphs.filter((g) => !coloured.some((p) => inside(g, p))),
      coloured: coloured.map((p) => ({ ...p, glyphs: glyphs.filter((g) => inside(g, p)) })),
      rings,
    };
  });
</script>

{#snippet outlines(list: Glyph[])}
  {#each list as g}<path d={g.path} transform="translate({g.x} {-g.y}) scale(1 -1)" />{/each}
{/snippet}

{#if drawing && layers}
  <span class="signed" lang="ar" dir="rtl">
    <!-- The text keeps its place, and is what screen readers read. -->
    <span class="text">{word.text}</span>
    <svg
      viewBox="0 {-EM - BASELINE} {drawing.width} {2 * EM}"
      style:width="{drawing.width / EM}em"
      aria-hidden="true"
    >
      {@render outlines(layers.plain)}
      {#each layers.coloured as part}
        {#if part.kind === 'place'}
          <g class="edge {part.state}">{@render outlines(part.glyphs)}</g>
          <g class="hollow">{@render outlines(part.glyphs)}</g>
        {:else}
          <g class="sign {part.state}">{@render outlines(part.glyphs)}</g>
        {/if}
      {/each}
      {#each layers.rings as ring}
        <circle class={[ring.kind, ring.state]} cx={ring.x} cy={-ring.y} r={RING} />
      {/each}
    </svg>
  </span>
{:else}
  <Dotted text={word.text} state={shown ? stateOf(word.irab) : null} />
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
