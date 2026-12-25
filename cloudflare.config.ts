import type { CloudflareConfig } from 'cf/config';

// Static hosting only: the app runs entirely in the browser. A missing file is a real 404.
export default {
  worker: {
    name: 'un7u',
    compatibilityDate: '2026-12-24',
    domains: ['un7u.23p.dev'],
    assets: { notFoundHandling: 'none' },
  },
} satisfies CloudflareConfig;
