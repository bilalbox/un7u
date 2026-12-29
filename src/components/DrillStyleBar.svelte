<script lang="ts">
  /**
   * Compact 3-mode selector shared by `Drills.svelte` and `#drill-lesson-<id>`
   * (`PassageDrill.svelte` / `Quiz.svelte`).
   */
  import { shownLocale } from '../lib/display.svelte';
  import type { DrillStyle } from '../lib/route';
  import { ui, uiTitle } from '../ui';
  import Mixed from './Mixed.svelte';
  import Title from './Title.svelte';

  let {
    value,
    onselect,
    showNote = false,
  }: {
    value: DrillStyle;
    onselect: (style: DrillStyle) => void;
    showNote?: boolean;
  } = $props();

  const STYLES: readonly DrillStyle[] = ['mixed', 'tape', 'audit'];
  const dir = $derived<'rtl' | 'ltr'>(shownLocale() === 'ar' ? 'rtl' : 'ltr');
</script>

<div class={['style-bar', !showNote && 'compact']} role="radiogroup" aria-label={ui.drills}>
  {#each STYLES as id (id)}
    <button type="button" role="radio" aria-checked={value === id} onclick={() => onselect(id)}>
      <Title title={uiTitle((s) => s.drillStyles[id])} />
    </button>
  {/each}
</div>
{#if showNote}
  <p class="style-note" {dir}><Mixed text={ui.drillStyleNotes[value]} {dir} /></p>
{/if}

<style>
  .style-bar {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.25rem;
    padding: 0.25rem;
    margin-top: 1rem;
    border-radius: 0.85rem;
    background: var(--tint);
  }
  .style-bar.compact {
    margin-top: 0;
    margin-bottom: 0.75rem;
  }
  .style-bar button {
    --gloss-size: var(--text-micro);
    min-block-size: 2.75rem;
    padding-inline: 0.35rem;
    border-radius: 0.65rem;
    font-size: var(--text-small);
    font-weight: 600;
    color: var(--muted);
    text-align: center;
    transition: background-color 140ms ease-out, color 140ms ease-out;
  }
  .style-bar button[aria-checked='true'] {
    background: var(--raised);
    color: var(--ink);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);
  }
  .style-note {
    margin: 0.5rem 0 0.75rem;
    color: var(--muted);
    font-size: var(--text-small);
    min-block-size: 2lh;
  }
</style>
