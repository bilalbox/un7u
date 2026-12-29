import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { shapes } from './build/shapes.ts';

/**
 * Fills the service worker's precache list with every file of the build, so
 * the whole app (all lessons and fonts included) is available offline after
 * the first visit.
 */
function precache(): Plugin {
  return {
    name: 'nahw-precache',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const sw = bundle['sw.js'];
        if (!sw || sw.type !== 'chunk') return;

        const hash = createHash('sha256');
        const files = Object.values(bundle).filter((f) => f !== sw && !f.fileName.endsWith('.map'));
        for (const f of files.sort((a, b) => a.fileName.localeCompare(b.fileName))) {
          hash.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source);
        }
        // Files such as `_headers` configure the host and are never served.
        const fromPublic = readdirSync('public').filter((name) => !name.startsWith('_')).sort();
        for (const name of fromPublic) hash.update(name).update(readFileSync(`public/${name}`));

        // The page is stored as `./`: hosts may redirect `index.html` there, and browsers
        // refuse a redirected response for a navigation.
        const names = [...files.map((f) => f.fileName), ...fromPublic].filter((name) => name !== 'index.html');
        const urls = [...new Set(['./', ...names])];
        sw.code = sw.code
          .replace('self.__PRECACHE__', JSON.stringify(urls))
          .replace('self.__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)));
      },
    },
  };
}

/** The single file has no manifest or icon files beside it, so drop the links. */
function standalone(): Plugin {
  return {
    name: 'nahw-standalone',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html
          .replace(/^\s*<link .*\n/gm, '')
          .replace(
            '</title>',
            '</title>\n    <meta name="claude:search" content="An Arabic grammar (nahw) course that follows the chapters of al-Ajurrumiyyah, in Arabic or with English or Indonesian explanations and word-by-word translations of the examples. The learner reads short lesson cards, taps the words of example sentences to see their i\'rab, takes quizzes with multiple choice, word bank and typed blanks, and drills i\'rab on Qur\'an verses, hadith and proverbs that open as lessons are completed. Minimal right-to-left layout with coloured i\'rab signs; works like a language-learning app." />',
          ),
    },
  };
}

/** The version and the commit it was built from, so that a report says which build it is about. */
function appVersion(): string {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  try {
    const commit = execFileSync('git', ['describe', '--always', '--dirty', '--exclude=*', '--abbrev=7'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return `${version} (${commit})`;
  } catch {
    return version;
  }
}

export default defineConfig(({ mode }) => {
  const define = { __APP_VERSION__: JSON.stringify(appVersion()) };
  // `npm run build:single` makes one self-contained HTML file for quick sharing.
  if (mode === 'single') {
    return {
      define,
      plugins: [standalone(), shapes(), svelte(), viteSingleFile()],
      publicDir: false as const,
      build: { outDir: 'dist-single', assetsInlineLimit: 1e8 },
    };
  }
  return {
    base: './',
    define,
    plugins: [shapes(), svelte(), precache(), cloudflare()],
    build: {
      rollupOptions: {
        input: { index: 'index.html', sw: 'src/sw.ts' },
        output: {
          entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/app-[hash].js'),
        },
      },
    },
  };
});
