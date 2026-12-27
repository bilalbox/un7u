<script lang="ts">
  /**
   * How a question is answered: one line that is always there, and a short drawing
   * of a finger doing it. The drawing opens by itself until the learner has
   * answered a question of this kind. It plays twice and stops on its last picture,
   * which is also what is shown where motion is reduced.
   */
  import { untrack } from 'svelte';
  import type { Way } from '../lib/progress';
  import { progress } from '../lib/progress.svelte';
  import { ui } from '../ui';

  let { way }: { way: Way } = $props();
  let open = $state(untrack(() => !progress.snapshot().hints.has(way)));
  let run = $state(0);
</script>

<!-- The finger, with its tip at 0, 0. -->
{#snippet finger()}
  <path
    class="finger"
    d="M-3 0a3 3 0 0 1 6 0V11l8.5 2.2a4 4 0 0 1 3 4.6L13 26a6 6 0 0 1-5.9 5H-.5a6 6 0 0 1-4.8-2.4L-12 19.5a2.9 2.9 0 0 1 4.3-3.9L-3 19.5z"
  />
{/snippet}

<div class={['how', { open }]}>
  <p>{ui.how[way]}</p>
  <button class="toggle" aria-expanded={open} onclick={() => (open = !open)}>{open ? ui.hideHow : ui.showHow}</button>
  {#if open}
    <button class="stage" aria-label={ui.playAgain} onclick={() => run++}>
      {#key run}
        <svg viewBox="0 0 200 108" class={way} aria-hidden="true" direction="ltr">
          {#if way === 'choice'}
            {#each [4, 32, 60] as y}<rect class="card" x="30" {y} width="140" height="22" rx="6" /><rect class="ink" x="42" y={y + 9} width={y === 32 ? 70 : 52} height="4" rx="2" />{/each}
            <g class="done"><rect class="picked" x="30" y="32" width="140" height="22" rx="6" /><rect class="ink" x="42" y="41" width="70" height="4" rx="2" /><path class="tick" d="M150 43l4 4 7-8" /></g>
            <g class="hand" style:--x="112px" style:--y="46px">{@render finger()}</g>
          {:else if way === 'find'}
            {#each [18, 76, 134] as x}<rect class="card" {x} y="24" width="48" height="28" rx="7" /><rect class="ink" x={x + 10} y="36" width="28" height="4" rx="2" />{/each}
            <g class="done"><rect class="picked" x="76" y="24" width="48" height="28" rx="7" /><rect class="ink" x="86" y="36" width="28" height="4" rx="2" /></g>
            <g class="hand" style:--x="100px" style:--y="44px">{@render finger()}</g>
          {:else if way === 'cloze'}
            <rect class="ink" x="14" y="20" width="44" height="4" rx="2" /><rect class="ink" x="142" y="20" width="44" height="4" rx="2" />
            <rect class="slot" x="70" y="10" width="60" height="24" rx="6" />
            <rect class="card" x="26" y="60" width="60" height="24" rx="7" /><rect class="ink" x="40" y="70" width="32" height="4" rx="2" />
            <rect class="slot" x="114" y="60" width="60" height="24" rx="7" />
            <g class="fly" style:--from="44px 50px"><rect class="picked" x="70" y="10" width="60" height="24" rx="7" /><rect class="ink" x="84" y="20" width="32" height="4" rx="2" /></g>
            <g class="hand" style:--x="144px" style:--y="74px">{@render finger()}</g>
          {:else if way === 'type'}
            <rect class="card" x="20" y="8" width="160" height="30" rx="7" />
            <text class="typed" x="168" y="30"><tspan class="letter one">ك</tspan></text>
            <text class="typed" x="168" y="30"><tspan class="letter two">كت</tspan></text>
            <text class="typed" x="168" y="30"><tspan class="letter three">كتب</tspan></text>
            <rect class="go" x="20" y="54" width="160" height="26" rx="7" /><path class="tick light" d="M93 67l5 5 9-10" />
            <g class="hand" style:--x="120px" style:--y="70px">{@render finger()}</g>
          {:else if way === 'roles'}
            {#each [138, 76, 14] as x}<rect class="ink" x={x + 8} y="10" width="32" height="5" rx="2" /><rect class="slot" {x} y="24" width="48" height="20" rx="6" />{/each}
            <rect class="card" x="106" y="66" width="56" height="22" rx="7" /><rect class="ink" x="119" y="75" width="30" height="4" rx="2" />
            <rect class="card" x="38" y="66" width="56" height="22" rx="7" /><rect class="ink" x="51" y="75" width="30" height="4" rx="2" />
            <g class="fly" style:--from="-28px 43px"><rect class="picked" x="138" y="24" width="48" height="20" rx="6" /><rect class="ink" x="147" y="32" width="30" height="4" rx="2" /></g>
            <g class="hand" style:--x="136px" style:--y="80px">{@render finger()}</g>
          {:else}
            <rect class="slot" x="62" y="2" width="76" height="50" rx="8" />
            <text class="word" x="100" y="38">كِتَاب</text>
            <text class="word done" x="100" y="38">كِتَابٌ</text>
            {#each [['ـٌ', 128], ['ـً', 80], ['ـٍ', 32]] as const as [mark, x]}<rect class="card" {x} y="66" width="40" height="28" rx="7" /><text class="mark" x={x + 20} y="83">{mark}</text>{/each}
            <g class="hand" style:--x="150px" style:--y="82px">{@render finger()}</g>
          {/if}
        </svg>
      {/key}
    </button>
  {/if}
</div>

<style>
  .how {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: start;
    column-gap: 1rem;
    margin-bottom: 1.25rem;
    color: var(--muted);
    font-size: var(--text-small);
    line-height: 1.6;
  }
  .open {
    padding: 0.75rem 1rem;
    border-radius: 0.75rem;
    background: var(--tint);
    color: var(--ink);
  }
  .toggle {
    min-width: 2.75rem;
    min-height: 2.75rem;
    margin-block: -0.6rem;
    text-align: end;
    text-decoration: underline;
    text-underline-offset: 0.3em;
  }
  @media (forced-colors: active) {
    .toggle {
      padding-inline: 0.5rem;
    }
  }
  .stage {
    grid-column: 1 / -1;
    margin-top: 0.75rem;
    border-radius: 0.5rem;
  }
  svg {
    display: block;
    width: min(100%, 15rem);
    margin-inline: auto;
    overflow: visible;
  }

  .card {
    fill: var(--raised);
    stroke: var(--control);
    stroke-width: 1.5;
  }
  .slot {
    fill: none;
    stroke: var(--control);
    stroke-width: 1.5;
    stroke-dasharray: 4 3;
  }
  .ink {
    fill: var(--control);
  }
  .picked {
    fill: var(--right-tint);
    stroke: var(--right);
    stroke-width: 2;
  }
  .tick {
    fill: none;
    stroke: var(--right);
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .go {
    fill: var(--ink);
  }
  .light {
    stroke: var(--on-ink);
  }
  .finger {
    fill: var(--raised);
    stroke: var(--ink);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  text {
    fill: var(--ink);
    font: 400 22px var(--naskh);
    text-anchor: middle;
  }
  .typed {
    text-anchor: start;
    direction: rtl;
  }
  .word {
    font-size: 34px;
  }
  .word.done {
    fill: var(--right);
  }

  /* As drawn, each scene is at its end; the animations lead up to that. */
  .one,
  .two {
    opacity: 0;
  }
  .hand {
    transform: translate(var(--x), var(--y));
  }
  @media (prefers-reduced-motion: no-preference) {
    .hand {
      animation: tap 2.3s ease-in-out 2 both;
    }
    .done {
      animation: appear 2.3s linear 2 both;
    }
    .fly {
      animation: fly 2.3s ease-in-out 2 both;
    }
    .letter {
      animation: 2.3s linear 2 both;
    }
    .one {
      animation-name: first;
    }
    .two {
      animation-name: second;
    }
    .three {
      animation-name: third;
    }
    .type .hand {
      animation-name: late-tap;
    }
  }
  @keyframes tap {
    0% {
      transform: translate(calc(var(--x) + 34px), calc(var(--y) + 26px));
    }
    32%,
    44% {
      transform: translate(var(--x), var(--y));
    }
    38% {
      transform: translate(var(--x), var(--y)) scale(0.84);
    }
  }
  @keyframes late-tap {
    0%,
    55% {
      transform: translate(calc(var(--x) + 34px), calc(var(--y) + 26px));
    }
    75%,
    87% {
      transform: translate(var(--x), var(--y));
    }
    81% {
      transform: translate(var(--x), var(--y)) scale(0.84);
    }
  }
  @keyframes appear {
    0%,
    38% {
      opacity: 0;
    }
    44%,
    100% {
      opacity: 1;
    }
  }
  @keyframes fly {
    0%,
    40% {
      translate: var(--from);
      opacity: 0;
    }
    43% {
      translate: var(--from);
      opacity: 1;
    }
    65%,
    100% {
      translate: 0 0;
      opacity: 1;
    }
  }
  @keyframes first {
    0%,
    12%,
    26%,
    100% {
      opacity: 0;
    }
    13%,
    25% {
      opacity: 1;
    }
  }
  @keyframes second {
    0%,
    25%,
    41%,
    100% {
      opacity: 0;
    }
    26%,
    40% {
      opacity: 1;
    }
  }
  @keyframes third {
    0%,
    40% {
      opacity: 0;
    }
    41%,
    100% {
      opacity: 1;
    }
  }
</style>
