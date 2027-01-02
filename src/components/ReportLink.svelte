<script lang="ts">
  import { devicePixelRatio, innerHeight, innerWidth } from 'svelte/reactivity/window';
  import { settings, shownLocale } from '../lib/display.svelte';
  import { progress } from '../lib/progress.svelte';
  import { pwa } from '../lib/pwa.svelte';
  import { REPORT_EMAIL, reportHref } from '../lib/report';
  import { report } from '../lib/report.svelte';
  import type { Route } from '../lib/route';
  import { stringsFor, ui } from '../ui';

  let { route }: { route: Route } = $props();

  const size = $derived(
    innerWidth.current && innerHeight.current && devicePixelRatio.current
      ? `${innerWidth.current}x${innerHeight.current} @${devicePixelRatio.current}`
      : 'unknown',
  );

  const link = $derived(
    reportHref(
      {
        version: __APP_VERSION__,
        build: import.meta.env.MODE === 'single' ? 'single file' : 'web',
        route,
        about: report.about,
        settings,
        shown: shownLocale(),
        offline: pwa.offlineReady,
        saved: progress.durable,
        window: size,
        browser: globalThis.navigator?.userAgent ?? 'unknown',
      },
      // In the language the learner chose, even while the help language is shown.
      stringsFor(settings.locale),
      { online: globalThis.navigator?.onLine ?? true },
    ),
  );
</script>

<!-- The address in the title helps where no email app is set up. -->
<footer style:--clearance="{report.clearance}px">
  <a
    href={link.href}
    target={link.external ? '_blank' : undefined}
    rel={link.external ? 'noopener noreferrer' : undefined}
    title={link.external ? undefined : REPORT_EMAIL}>{ui.report}</a
  >
</footer>

<style>
  footer {
    padding: 0 var(--gutter) calc(0.5rem + env(safe-area-inset-bottom) + var(--clearance));
    text-align: center;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    color: var(--muted);
    font-size: var(--text-small);
    text-decoration: underline;
    text-decoration-color: var(--line);
    text-underline-offset: 0.3em;
  }
  /* The result panel is not pinned on a short window. */
  @media (max-height: 30rem) {
    footer {
      padding-bottom: calc(0.5rem + env(safe-area-inset-bottom));
    }
  }
</style>
