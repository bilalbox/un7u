# AGENTS.md

Guidance for coding agents working in `un7u` (Unhu / اُنْحُ).

## Project overview

Offline-first Arabic grammar PWA built with Svelte 5, TypeScript 7.1, and Vite 8, with zero runtime dependencies and no backend server. Deployed to Cloudflare Workers static assets (`npm run build`) and as a single-file bundle (`npm run build:single`).

## Verification commands

Run these after every change before wrapping up:

```sh
npm run check         # svelte-check --tsconfig ./tsconfig.json && tsc -p tsconfig.sw.json && tsc -p tsconfig.node.json
npm test              # vitest run (content, engine, i'rab, mastery, storage, help, and vocab invariants)
npm run build         # production Workers asset build -> .cloudflare/output/
npm run build:single  # self-contained single HTML build -> dist-single/
```

The same four run in CI (`.github/workflows/ci.yml`) on every push to `master` and every pull request. Install packages with pnpm (`pnpm install`).

## Architecture & module seams

- **Plain-TypeScript domain cores** in `src/lib/` MUST contain zero Svelte runes (`$state`, `$derived`, `$effect`) and no unnecessary DOM/browser coupling:
  - `src/lib/irab.ts`, `src/lib/signed.ts`, `src/lib/tree.ts`, `src/lib/text.ts`
  - `src/lib/storage.ts`, `src/lib/progress.ts`, `src/lib/session.ts`, `src/lib/lesson.ts`, `src/lib/display.ts`, `src/lib/route.ts`, `src/lib/report.ts`
  - `src/lib/curriculum.ts`, `src/lib/words.ts`, `src/lib/examples.ts`, `src/lib/glossary.ts`
  - `src/lib/numbers.ts` (grammar), `src/lib/number-attempt.ts` (deck and attempts), `src/lib/number-session.ts`
  - `src/lib/drill-run.ts`, `src/lib/retry-queue.ts`, `src/lib/spot-error.ts`, `src/lib/passage-drill.ts`, `src/lib/passage-pool.ts`
  - `src/lib/question/attempt.ts`, `src/lib/question/builders.ts`, `src/lib/question/catalog.ts`, `src/lib/question/markup.ts`, `src/lib/question/types.ts`, `src/lib/question/index.ts`
- **Thin reactive adapters** live in `*.svelte.ts`: `src/lib/progress.svelte.ts`, `src/lib/display.svelte.ts`, `src/lib/router.svelte.ts`, `src/lib/pwa.svelte.ts`, `src/lib/shapes.svelte.ts`, `src/lib/miss.svelte.ts`, `src/lib/report.svelte.ts`. Keep business logic in the plain-TS modules and subscribe/proxy via these adapters.
- **Classic service worker**: `src/sw.ts` is bundled as a classic service worker (no runtime `export` statements) and type-checked separately via `tsconfig.sw.json`.
- **Build-time HarfBuzz plugin**: `build/shapes.ts` generates `virtual:shapes` glyph outlines at build time and is type-checked via `tsconfig.node.json`.

## Storage contract (ADR-0001)

Read `docs/adr/0001-split-browser-storage.md` before touching persistence:

- Never bump the `nahw` IndexedDB database past schema version `1` (`questions` and `lessons` object stores).
- Keep warm-up word states, interface hints, and display settings in `localStorage` (`nahw-words`, `nahw-hints`, `nahw-settings`) behind the `Storage` seam in `src/lib/storage.ts`.
- Keep JSON progress backups at format `version: 1` (with `words` and `hints` optional) so older cached builds and backups remain compatible.

## Domain vocabulary

Follow `GLOSSARY.md` for naming in code, docs, and comments:
**Curriculum**, **Lesson**, **Matn**, **Example**, **Drill Passage**, **Warm-Up**, **I'rab Analysis**, **Signed Word**, **Lesson Study**, **Practice Session**, **Question Attempt**, **Learner Progress**, **Mastery**, **Display Context**, and **Help Language**.

## Content & localization invariants

All of the following are enforced by `npm test` (`tests/content.test.ts`, `tests/words.test.ts`, `tests/help.test.ts`, `tests/title.test.ts`):

- **Genitive term**: Always author genitive as `خفض` (never `جر`) in content and explanations; runtime `term()` in `src/lib/display.svelte.ts` / `toJarr()` in `src/lib/text.ts` converts it when the learner selects `الجر`.
- **Stable IDs**: Never renumber or rename `question.id`, `passage.id`, or `word.id` — persisted progress records reference them.
- **Help Language alignment**: Keep choice counts/positions, cloze/type blanks, and word bank order identical across `core.json`, `ar.json`, `en.json`, and `id.json` so mid-question Help Language toggles preserve learner selections via `QuestionAttempt.localize()`.
- **Non-Arabic lesson completeness**: Every non-Arabic lesson file (`en.json`, `id.json`) must provide `goal`, `cards`, `summary` (matching structure across locales), `glosses`, `translations` (with `**…**` focus markup), `glossary` (covering every `word.guide` role, status, and marker), `why`, and a `questions` entry for every question ID.
- **Bidirectional text**: Render mixed Arabic/LTR strings through `src/components/Mixed.svelte` or `src/components/Rich.svelte`, never bare text interpolation.
- **Titles**: Every title (screen, unit, lesson, explanation card, lesson part, drill collection or mode, quiz, review, results) shows its Arabic first and, when the shown language is not Arabic, a smaller muted translation below it. Render titles only through `src/components/Title.svelte` (`inline` within a sentence), with a `TitlePair` from `uiTitle`, `lessonTitle`, `unitTitle`, or `cardTitle` in `src/ui/index.ts`. Lesson and unit translations live in `src/content/titles.json`. Buttons, field labels, headings inside Settings, messages, question prompts, and counts are not titles and stay in the shown language. See "Titles" in `README.md`.
- **Wording**: In learner-facing English and Indonesian, call الموقع "role"/"fungsi", الحالة "case"/"status", and المراجعة "review"/"pengulangan"; write grammar terms in Arabic script, never transliterated (`إعراب`, not "i‘rab"). See "Wording" in `README.md`. Enforced in part by `tests/title.test.ts`.
- **UI dictionaries**: Every key added to `src/ui/ar.ts` must also be added to `src/ui/en.ts` and `src/ui/id.ts` (and registered in `src/ui/index.ts`).
- **Warm-Up vocabulary**: Lesson examples (excluding quoted sources) and questions may only use words defined in `src/content/words.json` (at most 12 new words per lesson, never used before their teaching lesson) or listed in `tests/not-asked.json`.
