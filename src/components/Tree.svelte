<script lang="ts">
  import { onMount } from 'svelte';
  import type { SyntaxTree } from '../content/types';
  import { settings, term } from '../lib/display.svelte';
  import { layoutTree, type TreeLayout } from '../lib/tree';
  import { uiTitle } from '../ui';
  import Title from './Title.svelte';

  let { tree }: { tree: SyntaxTree } = $props();
  const headingId = $props.id();

  /** `--naskh-item` and `--text-micro`, in rem: what is measured is what is drawn. */
  const WORD = 1.5;
  const SMALL = 0.875;

  /** The tree with the learner's choice of term. */
  const shown = $derived<SyntaxTree>({
    nodes: tree.nodes.map((n) => ({ ...n, tag: term(n.tag), ...(n.sign && { sign: term(n.sign) }) })),
    arcs: tree.arcs.map((a) => ({ ...a, label: term(a.label) })),
    groups: tree.groups?.map((g) => ({ ...g, label: term(g.label) })) ?? [],
  });
  const spoken = $derived(
    shown.arcs.map((a) => `${shown.nodes[a.from]!.text}: ${a.label} ← ${shown.nodes[a.to]!.text}`).join('، '),
  );

  // Widths depend on the fonts, so nothing is drawn before they are ready.
  let measured = $state(false);
  onMount(async () => {
    await Promise.all(['400 24px "Scheherazade New"', '400 13px "Plex Arabic"', '600 13px "Plex Arabic"'].map((f) => document.fonts.load(f, 'نحو'))).catch(
      () => {},
    );
    measured = true;
  });

  const pen = document.createElement('canvas').getContext('2d')!;
  const width = (font: string) => (s: string) => {
    pen.font = font;
    return pen.measureText(s).width;
  };
  const drawn = $derived.by<{ rem: number; layout: TreeLayout } | null>(() => {
    // The root font size follows this setting.
    void settings.size;
    if (!measured) return null;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const layout = layoutTree(shown, {
      rem,
      word: width(`400 ${WORD * rem}px "Scheherazade New"`),
      small: width(`600 ${SMALL * rem}px "Plex Arabic"`),
    });
    return { rem, layout };
  });
</script>

<h3 id={headingId}><Title title={uiTitle((s) => s.tree)} /></h3>
{#if drawn}
  {const { rem, layout } = $derived(drawn)}
  {const pad = $derived(0.25 * rem)}
  <!-- A tree much wider than the screen scrolls, so that its words stay readable. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="scroll" dir="rtl" tabindex="0" role="region" aria-labelledby={headingId}>
  <svg
    viewBox="{-pad} 0 {layout.width + 2 * pad} {layout.height}"
    style:width="{layout.width + 2 * pad}px"
    style:min-width="{0.8 * layout.width}px"
    role="img"
    aria-label={spoken}
    lang="ar"
    direction="rtl"
  >
    {#each layout.groups as g, i}
      <path class="bracket" d={g.path} />
      <text class="small muted" x={g.label[0]} y={g.label[1]}>{shown.groups![i]!.label}</text>
    {/each}
    {#each shown.nodes as n, i}
      {const p = $derived(layout.nodes[i]!)}
      {#if n.hidden}
        <rect class="hidden" x={p.x - p.half} y={p.box[0]} width={2 * p.half} height={p.box[1]} rx={0.4 * rem} />
      {/if}
      <text class={['word', n.state, n.hidden && 'muted']} x={p.x} y={p.word}>{n.text}</text>
      <text class="small muted" x={p.x} y={p.tag}>{n.tag}</text>
      {#if n.sign}<text class={['small', 'sign', n.state]} x={p.x} y={p.sign}>{n.sign}</text>{/if}
    {/each}
    {#each layout.arcs as a, i}
      {const arc = $derived(shown.arcs[i]!)}
      <g class={arc.state}>
        <path class="arc" d={a.path} />
        <path
          class="tip"
          d="M{a.tip[0]} {a.tip[1]}l{-0.28 * rem} {-0.45 * rem}h{0.56 * rem}z"
        />
        <text class="small label" x={a.label[0]} y={a.label[1] + 0.28 * rem}>{arc.label}</text>
      </g>
    {/each}
  </svg>
  </div>
{/if}

<style>
  h3 {
    --gloss-size: var(--text-micro);
    margin-top: 1.25rem;
    font-size: var(--text-small);
    font-weight: 400;
    color: var(--muted);
  }
  svg {
    display: block;
    flex: 0 0 auto;
    max-width: 100%;
    height: auto;
    margin: 0.25rem auto 0.75rem;
  }
  text {
    text-anchor: middle;
    fill: var(--ink);
  }
  .word {
    font: 400 var(--naskh-item) var(--naskh);
  }
  .small {
    font: 400 var(--text-micro) var(--sans);
  }
  .sign {
    font-weight: 600;
    fill: var(--c, var(--ink));
  }
  .muted {
    fill: var(--muted);
  }
  .label {
    font-weight: 600;
    fill: var(--c, var(--ink));
    stroke: var(--ground);
    stroke-width: 0.55rem;
    stroke-linejoin: round;
    paint-order: stroke;
  }
  .arc {
    fill: none;
    stroke: var(--c, var(--control));
    stroke-width: 1.75px;
  }
  .tip {
    fill: var(--c, var(--control));
  }
  .bracket {
    fill: none;
    stroke: var(--control);
    stroke-width: 1.25px;
  }
  .hidden {
    fill: none;
    stroke: var(--control);
    stroke-dasharray: 4 3;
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
</style>
