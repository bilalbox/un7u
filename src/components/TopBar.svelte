<script lang="ts">
  import type { Snippet } from 'svelte';
  import { HOME_ROUTE, type Route } from '../lib/route';
  import { go } from '../lib/router.svelte';
  import { digits, ui } from '../ui';
  import Icon from './Icon.svelte';
  import ScreenHeader from './ScreenHeader.svelte';
  let { done, total, back = HOME_ROUTE, trailing }: { done: number; total: number; back?: Route; trailing?: Snippet } = $props();
</script>

<ScreenHeader gap="wide" {trailing}>
  <button class="close" onclick={() => go(back)} aria-label={ui.close}><Icon name="close" /></button>
  <div
    class="track"
    role="progressbar"
    aria-label={ui.progress}
    aria-valuemin="0"
    aria-valuemax={total}
    aria-valuenow={done}
    aria-valuetext={ui.score(digits(done), digits(total))}
  >
    <div class="fill" style:width="{(done / total) * 100}%"></div>
  </div>
</ScreenHeader>

<style>
  .close {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-inline-start: -0.6rem;
  }
  .track {
    flex: 1;
    height: 0.375rem;
    border-radius: 1rem;
    background: var(--line);
    overflow: hidden;
  }
  .fill {
    height: 100%;
    border-radius: inherit;
    background: var(--ink);
    transition: width 0.25s ease-out;
  }
  @media (forced-colors: active) {
    .track {
      outline: 1px solid;
    }
    .fill {
      background: CanvasText;
    }
  }
</style>
