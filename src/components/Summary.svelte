<script lang="ts">
  import type { Branch, SummaryBlock } from '../content/types';
  import { bare, dirOf } from '../lib/text';
  import { ui } from '../ui';
  import Mixed from './Mixed.svelte';
  import Rich from './Rich.svelte';

  let { blocks, dir }: { blocks: readonly SummaryBlock[]; dir: 'rtl' | 'ltr' } = $props();

  /** The four states keep their colours where a cell or branch is just their name. */
  const STATES: Record<string, string> = { الرفع: 'raf', النصب: 'nasb', الخفض: 'khafd', الجزم: 'jazm' };
  const stateOf = (s: string) => STATES[bare(s)];
</script>

{#snippet branch(b: Branch)}
  <li>
    <p><span class={['name', stateOf(b.text)]}><Mixed text={b.text} /></span>{#if b.note}<span class="note"><Mixed text={b.note} /></span>{/if}</p>
    {#if b.children}<ul>{#each b.children as c}{@render branch(c)}{/each}</ul>{/if}
  </li>
{/snippet}

<div class="summary" {dir}>
  {#each blocks as block}
    {#if 'table' in block}
      <!-- Keyboard-scrollable overflow region (WCAG 2.1.1). -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="scroll" tabindex="0" role="region" aria-label={ui.summary}>
        <table>
          <thead>
            <tr>{#each block.table.head as cell}{#if cell}<th scope="col" class={stateOf(cell)}><Mixed text={cell} /></th>{:else}<td></td>{/if}{/each}</tr>
          </thead>
          <tbody>
            {#each block.table.rows as row}
              <tr>
                {#each row as cell, i}
                  {#if i === 0 && cell}<th scope="row" class={stateOf(cell)}><Mixed text={cell} /></th>
                  {:else}<td class={stateOf(cell)}><Mixed text={cell} /></td>{/if}
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else if 'diagram' in block}
      <div class="diagram">
        <p class="root"><Mixed text={block.diagram.text} /></p>
        <ul>{#each block.diagram.children ?? [] as c}{@render branch(c)}{/each}</ul>
      </div>
    {:else}
      <ul class="points">
        {#each block.points as point}<li dir={dirOf(point)}><Rich text={point} /></li>{/each}
      </ul>
    {/if}
  {/each}
</div>

<style>
  .summary {
    font-size: var(--text-body);
    line-height: 1.75;
  }
  .summary > * + * {
    margin-top: 1.5rem;
  }

  table {
    flex: 1 0 100%;
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-small);
    font-variant-numeric: tabular-nums;
    text-align: start;
  }
  th,
  td {
    padding: 0.5rem 0.35rem;
    border-bottom: 1px solid var(--line);
    text-align: start;
    vertical-align: top;
    font-weight: 400;
  }
  thead :is(th, td) {
    border-bottom: 2px solid var(--control);
    font-size: var(--text-small);
    color: var(--c, var(--muted));
  }
  tbody th {
    font-weight: 600;
    color: var(--c, var(--ink));
  }

  /* A branching diagram: a trunk along the starting side, a twig to each item. */
  .root {
    font-weight: 600;
    font-size: var(--text-lead);
  }
  .diagram ul {
    margin-inline-start: 0.5rem;
  }
  .diagram li {
    position: relative;
    padding-inline-start: 1.15rem;
  }
  .diagram li::before,
  .diagram li::after {
    content: '';
    position: absolute;
    inset-inline-start: 0;
    border: 0 solid var(--control);
  }
  .diagram li::before {
    top: 0;
    width: 0.8rem;
    height: 1.2em;
    border-inline-start-width: 1.5px;
    border-bottom-width: 1.5px;
    border-end-start-radius: 0.4rem;
  }
  .diagram li:not(:last-child)::after {
    top: 0;
    bottom: 0;
    border-inline-start-width: 1.5px;
  }
  .diagram li p {
    padding-block: 0.2rem;
  }
  .name {
    font-weight: 600;
    color: var(--c, var(--ink));
  }
  .diagram ul ul .name {
    font-weight: 400;
  }
  .note {
    margin-inline-start: 0.6rem;
    color: var(--muted);
  }

  .points li {
    padding-inline-start: 1.1rem;
    position: relative;
  }
  .points li + li {
    margin-top: 0.6rem;
  }
  .points li::before {
    content: '';
    position: absolute;
    inset-inline-start: 0.1rem;
    top: 0.72em;
    width: 0.4rem;
    height: 0.4rem;
    border-radius: 50%;
    background: var(--control);
  }

  .raf {
    --c: var(--raf);
    color: var(--c);
  }
  .nasb {
    --c: var(--nasb);
    color: var(--c);
  }
  .khafd {
    --c: var(--khafd);
    color: var(--c);
  }
  .jazm {
    --c: var(--jazm);
    color: var(--c);
  }
</style>
