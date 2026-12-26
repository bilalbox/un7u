<script lang="ts">
  import { go, type Path } from '../lib/router.svelte';
  import { helpLocale } from '../lib/settings.svelte';
  import { digits, ui } from '../ui';
  import HelpToggle from './HelpToggle.svelte';
  import Icon from './Icon.svelte';
  let { label, done, total, back = '' }: { label: string; done: number; total: number; back?: Path } = $props();
</script>

<header class={[helpLocale() && 'pinned']} dir={helpLocale() ? 'rtl' : undefined}>
  <button onclick={() => go(back)} aria-label={ui.close}><Icon name="close" /></button>
  <div
    class="track"
    role="progressbar"
    aria-label={label}
    aria-valuemin="0"
    aria-valuemax={total}
    aria-valuenow={done}
    aria-valuetext={ui.score(digits(done), digits(total))}
  >
    <div class="fill" style:width="{(done / total) * 100}%"></div>
  </div>
  <HelpToggle />
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 1.75rem;
  }
  button {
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
</style>
