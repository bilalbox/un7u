# Spike: Standalone Vocabulary & Missed-Words Review Surface (`#words`)

- **Date**: 2026-12-27
- **Status**: Proposed (design spike)
- **Related ADR**: [0001-split-browser-storage.md](../adr/0001-split-browser-storage.md)

---

## 1. Goal & Evidence

### Problem

The app curates **263** vocabulary words in `src/content/words.json` across all **51** lessons (`3`–`12` words introduced per lesson) and persists per-word status (`'known' | 'missed'`) in `nahw-words` (`localStorage`). Today, that state is only writable through **Warm-Up** (`src/screens/WarmUp.svelte`), which runs **once** before step 1 of a lesson (`src/screens/Lesson.svelte:44-50`), and is only re-asked when `wordsToAsk()` (`src/lib/words.ts:47-56`) finds the word in a *later* lesson.

This creates three gaps for learners:

1. **Dead-end missed words**: Once a word is marked `'missed'` in its introducing lesson and does not reappear in any subsequent lesson, Warm-Up never surfaces it again.
2. **Skipped or Arabic-first learners**: Learners who skip Warm-Up, test out of a lesson, or study in Arabic (`settings.locale === 'ar'`, `settings.help === 'none'`) before turning on a Help Language (`en` or `id`) have no way to practice missed/unseen words or change which glosses stay hidden in `Example.svelte` (`src/components/Example.svelte:45`).
3. **No inspection/override control**: There is no place to see which words the app currently considers `'known'` vs `'missed'` or flip a word manually.

### Audit of `src/content/words.json` (51 lessons, units 1–9)

Measured directly against `src/content/words.json` and `src/content/lessons/*/core.json`:

- **Total words**: **263** across **51** lessons (`0` missing lesson IDs; `3`–`12` words/lesson).
- **Breakdown by `kind`**:
  - `noun`: **128** (`48.7%`)
  - `verb`: **89** (`33.8%`)
  - `adjective`: **46** (`17.5%`)
- **Dead-end words under `wordsToAsk` semantics** (using `wordsIn(lesson)` = `catalog.arabicWords(lesson)` and `findWord` bare/prefix matching in `src/lib/words.ts`):
  - **82 of 263 words (`31.2%`)** never reappear in any lesson after their introducing lesson.
  - Of those 82 dead-end words, **64** never appear in any drill passage (`src/content/drills/*.json`) either.
  - *(Note: Plan 007's background summary estimated `81`; matching `catalog.arabicWords(lesson)` exactly yields `82`, while scanning `JSON.stringify(lesson)` yields `78` because 4 words—`amara`, `qalb`, `thawb`, `ghulam`—appear only inside `irab`/`matn` strings of later lessons, which `wordsIn` does not scan.)*

#### Unit Breakdown

| Unit | Lessons | Words | Nouns | Verbs | Adjectives | Dead-end words | Dead-end share |
| ---: | ------: | ----: | ----: | ----: | ---------: | -------------: | -------------: |
| 1 | 4 | 39 | 14 | 14 | 11 | 5 | 12.8% |
| 2 | 8 | 47 | 22 | 20 | 5 | 4 | 8.5% |
| 3 | 7 | 32 | 17 | 14 | 1 | 1 | 3.1% |
| 4 | 3 | 15 | 6 | 8 | 1 | 3 | 20.0% |
| 5 | 6 | 30 | 14 | 8 | 8 | 11 | 36.7% |
| 6 | 4 | 19 | 14 | 2 | 3 | 6 | 31.6% |
| 7 | 10 | 44 | 20 | 13 | 11 | 28 | 63.6% |
| 8 | 2 | 10 | 8 | 1 | 1 | 5 | 50.0% |
| 9 | 7 | 27 | 13 | 9 | 5 | 19 | 70.4% |
| **Total** | **51** | **263** | **128** | **89** | **46** | **82** | **31.2%** |

Units **9 (`70.4%`, 19/27)**, **7 (`63.6%`, 28/44)**, and **8 (`50.0%`, 5/10)** have the highest shares of single-lesson words, accounting for **52 of the 82** dead-end words (`63.4%`), with Unit 7 alone contributing the largest absolute count (**28**).

#### Distractor Pool Verification (`src/lib/question/builders.ts:390-404`)

`catalog.wordItem(word, locale)` (`src/lib/question/catalog.ts:135-141`) delegates to `wordItemFor(word, locale, vocabulary, rng)`, which filters the **full** 263-word `vocabulary` array by `w.kind === word.kind && w.meaning[locale] !== correct`, deduplicates `meaning[locale]`, and slices 3 wrong options.

Verified unique wrong-meaning pool sizes across all 263 words:

| `kind` | Count | Unique meanings (`en`) | Min wrong pool (`en`) | Unique meanings (`id`) | Min wrong pool (`id`) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `noun` | 128 | 128 | 127 | 127 | 126 |
| `verb` | 89 | 89 | 88 | 89 | 88 |
| `adjective` | 46 | 46 | 45 | 46 | 45 |

Even a 1-word review batch (`missed.length === 1`) is guaranteed to produce 1 correct answer and 3 distinct wrong meanings in both `en` and `id`.

---

## 2. Proposed Route, Domain Helpers, and Component Contract

### 2.1 Route & Arabic-Only Behavior

- **New hash route**: `#words` (and optional `#words-review` if review runs on its own route; see §2.4).
  - `src/lib/router.svelte.ts`: add `{ readonly name: 'words' }` to `Route` and `'words'` to `Path` (plus `parseHash` match `if (path === 'words') return { name: 'words' };`).
  - `src/App.svelte`: route `at.name === 'words'` to `<Words />`.
- **Visibility when `meaningLocale() === 'ar'`**:
  - `meaningLocale()` (`src/lib/display.svelte.ts:69`) returns `helpLocale() ?? settings.locale`. It is `'ar'` **only** when `settings.locale === 'ar'` and `settings.help === 'none'`.
  - **Home entry**: hidden whenever `meaningLocale() === 'ar'` (matching how Warm-Up itself does not exist in Arabic-only mode, since `words.json` has only `en` and `id` meanings and `ar.json` lesson files omit `glosses`).
  - **Direct `#words` navigation when `meaningLocale() === 'ar'`**: instead of crashing or showing empty glosses, `Words.svelte` renders a short guidance note explaining that word review uses translations / a Help Language, with a primary `<a class="button" href="#options">` pointing to Settings (`#options`) and a `<a class="button quiet" href="#home">` fallback.
- **Explicit guard in `WarmUp.svelte:20` (mandatory safety fix)**:
  - Today, `src/screens/WarmUp.svelte:20` does an unchecked cast:
    ```ts
    const locale = $derived(meaningLocale() as HelpLocale);
    ```
  - This only avoids crashing in `Lesson.svelte` because `wordsToAsk(lesson, meaningLocale(), snap.words)` returns `[]` when `meaningLocale() === 'ar'`. If `WarmUp.svelte` is ever mounted with `meaningLocale() === 'ar'` (or `words.length === 0`), `word` or `word.meaning[locale]` becomes `undefined` and `catalog.wordItem(word, locale)` breaks.
  - Guard `WarmUp.svelte` explicitly:
    1. Derive `const rawLocale = $derived(meaningLocale());` and `const helpLang = $derived(rawLocale === 'ar' ? null : rawLocale);`.
    2. Guard the body with `{#if !helpLang || !word}` (calling `ondone()` or rendering a minimal fallback with `skipLabel` / `#options` link) so `catalog.wordItem(word, helpLang)` and `word.meaning[helpLang]` are never evaluated with `'ar'` or an empty queue.

### 2.2 Word Pool Scoping & Filters

#### Scoped Pool

Default pool: **words from visited lessons** (`snap.lessons.get(w.lesson)?.visited === true`), **unioned** with any word ID that already has a recorded entry in `snap.words` (`snap.words.has(w.id)`).

Why this default fits the curriculum:
- Respects lesson ordering and avoids spoiling vocabulary from unvisited units (matching `Example.svelte` / `canPractise` gating).
- Immediately captures learners who started in Arabic (`visited === true` for completed/opened lessons) and later enabled a Help Language: all words from their visited lessons appear as `unseen` and can be reviewed or marked `'known'`.
- Unioning `snap.words.has(w.id)` ensures any word imported via `BackupV1` or recorded in a previous build remains visible even if its lesson record is absent.
- **Empty-pool state**: If a brand-new learner visits `#words` before opening any lesson (`visited` is false for all 51 lessons and `snap.words.size === 0`), show a clear empty note and a link to `#lesson-${snap.currentLesson.id}`.

#### Filter Tabs

| Filter | Predicate on scoped pool | Purpose |
| --- | --- | --- |
| **Missed** (`'missed'`) | `wordStates.get(w.id) === 'missed'` | Primary remediation queue (including the 82 dead-end words) |
| **Unseen** (`'unseen'`) | `!wordStates.has(w.id)` | Words from visited lessons skipped in Warm-Up or met before enabling Help Language |
| **Known** (`'known'`) | `wordStates.get(w.id) === 'known'` | Inspect/verify words whose glosses are hidden in `Example.svelte` |
| **All** (`'all'`) | All words in scoped pool | Browse everything encountered so far |

Default active filter on mount: `'missed'` when `missedCount > 0`, otherwise `'unseen'` (or `'all'` if both missed and unseen are empty).

### 2.3 Pure Domain Helpers (`src/lib/words.ts`) — ADR-0001 Compatible

Keep `src/lib/words.ts` pure (zero Svelte runes, zero storage side effects), matching existing `wordsToAsk` and `isKnown`:

```ts
export type WordFilter = 'all' | 'missed' | 'unseen' | 'known';

export const REVIEW_WORD_LIMIT = 12;

/** Words in the learner's active pool: from visited lessons or already recorded. */
export function scopedVocabulary(
  lessonStates: ReadonlyMap<string, Pick<LessonProgress, 'visited'>>,
  wordStates: ReadonlyMap<string, WordState>,
): VocabWord[] {
  return vocabulary.filter(
    (w) => lessonStates.get(w.lesson)?.visited || wordStates.has(w.id),
  );
}

/** Filters `pool` by persisted WordState (`'missed' | 'known' | undefined`). */
export function filterWords(
  pool: readonly VocabWord[],
  wordStates: ReadonlyMap<string, WordState>,
  filter: WordFilter,
): VocabWord[] {
  switch (filter) {
    case 'all':
      return [...pool];
    case 'missed':
      return pool.filter((w) => wordStates.get(w.id) === 'missed');
    case 'unseen':
      return pool.filter((w) => !wordStates.has(w.id));
    case 'known':
      return pool.filter((w) => wordStates.get(w.id) === 'known');
  }
}

/**
 * Selects up to `limit` (default 12, matching warm-up LIMIT) words to quiz:
 * missed words first (if included), then unseen words, preserving curriculum order
 * before `createWarmUpSession` shuffles the batch.
 */
export function wordsToReview(
  locale: Locale,
  lessonStates: ReadonlyMap<string, Pick<LessonProgress, 'visited'>>,
  wordStates: ReadonlyMap<string, WordState>,
  options: { readonly filter?: Exclude<WordFilter, 'all'>; readonly limit?: number } = {},
): VocabWord[] {
  if (locale === 'ar') return [];
  const limit = options.limit ?? REVIEW_WORD_LIMIT;
  const pool = scopedVocabulary(lessonStates, wordStates);
  if (options.filter) {
    return filterWords(pool, wordStates, options.filter).slice(0, limit);
  }
  const missed = filterWords(pool, wordStates, 'missed');
  const unseen = filterWords(pool, wordStates, 'unseen');
  return [...missed, ...unseen].slice(0, limit);
}
```

#### Persistence & Manual Toggle (Zero ADR-0001 Schema Change)

- **Browser storage (`ADR-0001`)**: `nahw-words` in `localStorage` remains `Record<string, 'known' | 'missed'>`. `BackupV1.words` and IndexedDB `nahw` v1 are completely untouched.
- **Manual known/missed toggle**: Each word row in `#words` can toggle `'known' <-> 'missed'` using the existing event API:
  ```ts
  progress.record({
    type: 'word',
    wordId: word.id,
    correct: state !== 'known',
  });
  ```
  - Flipping `'missed'` (or unseen) → `'known'` immediately hides that word's gloss in `Example.svelte` (`isKnown(lesson, w.text, snap.words)`).
  - Flipping `'known'` → `'missed'` immediately restores its gloss in `Example.svelte` and includes it in the Missed review queue.
  - Because `createReactiveProgress` (`src/lib/progress.svelte.ts:34-41`) bumps `wVer` on `'words'` notifications, `snap.words` updates reactively without reload.
- **Optional reset-to-unseen trade-off**: Today `ProgressEvent` (`src/lib/progress.ts:89`) only supports `{ type: 'word', wordId, correct: boolean }`, so there is no delete-entry event to move a word back to `undefined` (`unseen`). Supporting true reset-to-unseen would require adding `{ type: 'word-clear', wordId }` (or nullable state) to `ProgressEvent` while still keeping `nahw-words` JSON schema unchanged. Recommended default: **toggle `'known' <-> 'missed'` only** unless maintainers explicitly want a third "unseen" reset action (see §5 Open Question 3).

### 2.4 Generalizing `WarmUp.svelte` & Session Semantics

#### Existing `WarmUpSession` Behavior (`src/lib/session.ts:382-411`)

`createWarmUpSession(words, { progress, onStep: backToArabic })`:
- Shuffles `words` via `catalog.shuffle(words, deps.rng)` and wraps them in `createRetryQueue`.
- On `answer(correct)` when `!queue.isRetry`, records `progress.record({ type: 'word', wordId: word.id, correct })`:
  - First-try right → sets `'known'`.
  - First-try wrong / "I don't know" (`unsure` prop) → sets `'missed'` and re-queues in the same session; retrying it right later does **not** overwrite `'missed'` to `'known'` (`tests/session.test.ts:103-107`).
  - Re-quizzing a `'known'` word and missing it on first try transitions it back to `'missed'`.
- Calls `backToArabic()` on each `advance()` so Help Language resets per step consistently with `Lesson` and `Quiz`.

#### `WarmUp.svelte` Props Generalization

Current signature (`src/screens/WarmUp.svelte:14`):
```ts
let { words, ondone }: { words: VocabWord[]; ondone: () => void } = $props();
```

Proposed backward-compatible signature:
```ts
let {
  words,
  ondone,
  title = ui.wordsTitle,
  doneLabel = ui.toLesson,
  skipLabel = ui.skipWords,
  back = '',
  onclose,
}: {
  words: VocabWord[];
  ondone: () => void;
  title?: string;
  doneLabel?: string;
  skipLabel?: string;
  back?: Path;
  onclose?: () => void;
} = $props();
```

**Important `TopBar` / hash-routing subtlety**:
`TopBar.svelte:10` unconditionally executes `onclick={() => go(back)}` (i.e. `location.hash = back`). If `Words.svelte` renders `<WarmUp>` inline while the URL hash is already `#words`, passing `back="words"` to `TopBar` would set `location.hash = 'words'`, which does **not** fire `hashchange` and would leave the user stuck in the Warm-Up view!
Two clean ways to avoid that bug:
1. **Inline mode + `onclose` callback**: Add optional `onclose?: () => void` to `TopBar.svelte` (when set, close button calls `onclose()` instead of `go(back)`), and pass `onclose={ondone}` from `Words.svelte`. `Lesson.svelte` continues passing no `back` / `onclose`, keeping close → `#home`.
2. **Separate review route (`#words-review` or `#words?mode=review`)**: `Words.svelte` links to `#words-review`, and `WarmUp` passes `back="words"` so `TopBar` closes cleanly via `go('words')` and browser Back also works naturally.

### 2.5 `src/ui/{ar,en,id}.ts` Copy Sketch

Because `Strings = typeof ar` (`src/ui/index.ts:8`), every key must exist in `ar.ts`, `en.ts`, and `id.ts`. Draft keys following the repository's concise, bilingual-terminology style (with `Mixed` compatibility where needed):

| Key | `ar` | `en` | `id` |
| --- | --- | --- | --- |
| `vocab` | `'المفردات'` | `'Vocabulary'` | `'Kosakata'` |
| `vocabLine` | `'راجع الكلمات التي فاتتك واضبط ما يُخفى معناه في الأمثلة'` | `'Review missed words and choose which meanings stay hidden in examples'` | `'Ulangi kata yang terlewat dan atur arti yang disembunyikan di contoh'` |
| `vocabNeedHelp` | `'لمراجعة معاني الكلمات، اختر لغة المساعدة أو غيّر لغة التطبيق من الإعدادات.'` | `'To review word meanings, choose a help language or another app language in Settings.'` | `'Untuk mengulang arti kata, pilih bahasa bantuan atau bahasa aplikasi di Pengaturan.'` |
| `vocabEmpty` | `'ابدأ درسًا أولًا لتظهر كلماته هنا.'` | `'Start a lesson first to see its words here.'` | `'Mulai satu pelajaran dulu agar kata-katanya muncul di sini.'` |
| `vocabReviewMissed` | `(n: string) => \`راجع الكلمات الفائتة (${n})\`` | `(n: string) => \`Review missed words (${n})\`` | `(n: string) => \`Ulangi kata yang terlewat (${n})\`` |
| `vocabPracticeBatch` | `(n: string) => \`تدرّب على ${n} كلمات\`` | `(n: string) => \`Practise ${n} words\`` | `(n: string) => \`Latih ${n} kata\`` |
| `vocabFilters` | `{ missed: 'فائتة', unseen: 'غير مختبرة', known: 'معروفة', all: 'الكل' }` | `{ missed: 'Missed', unseen: 'Unseen', known: 'Known', all: 'All' }` | `{ missed: 'Terlewat', unseen: 'Belum diuji', known: 'Dikenal', all: 'Semua' }` |
| `vocabToggleKnown` | `'عدّها معروفة'` | `'Mark as known'` | `'Tandai dikenal'` |
| `vocabToggleMissed` | `'أعِدها للمراجعة'` | `'Mark as missed'` | `'Tandai terlewat'` |
| `vocabReviewTitle` | `'مراجعة المفردات'` | `'Vocabulary review'` | `'Ulangan kosakata'` |
| `vocabBack` | `'إلى المفردات'` | `'Back to vocabulary'` | `'Kembali ke kosakata'` |

*(Note: Arabic plural formatting for `vocabPracticeBatch` should be reviewed by a native Arabic editor before implementation, or written count-neutral e.g. `تدرّب على دفعة (${n})` to avoid dual/3–10/11+ agreement edge cases.)*

---

## 3. Navigation & Minimalism Trade-offs

Where should `#words` live in the UI without cluttering the Arabic-first grammar-focused home screen?

| Entry point | Pros | Cons | Recommendation |
| --- | --- | --- | --- |
| **A. Card on Home (`Home.svelte`)** below `إعراب practice` and `Examples` (`Home.svelte:69-83`), gated on `meaningLocale() !== 'ar'` | High discoverability; shows missed-word count badge when `missed > 0`; mirrors `#drills` and `#examples` `.drills` cards. | Adds a 3rd card on Home for `en`/`id`/help-language users; Home already has Now + 2 cards + Mastery + 9 Units. | **Best if shown conditionally** (e.g. only when `meaningLocale() !== 'ar'` **and** at least 1 lesson is visited or `missed > 0`), or as a compact `.drills` card matching the existing two. |
| **B. Link inside `#examples` (`Examples.svelte`)** | Zero new Home clutter; keeps Vocabulary adjacent to Examples (where `isKnown` hides glosses). | Low discoverability for learners looking to review missed words after a lesson; `#examples` is a search screen, not a review hub. | Good secondary cross-link (e.g. from `Example.svelte` or `#examples` header), poor primary entry. |
| **C. Link inside `#options` (`Settings.svelte`)** | Zero Home clutter; keeps grammar-focused screen pure. | Buries an active study/review loop inside static settings/backup/appearance controls. | Poor fit for a recurring practice surface; `#options` is for configuration and backup. |

**Recommendation**: Gate `#words` visibility on `meaningLocale() !== 'ar'`, and place a conditional entry card on `Home.svelte` (below `#examples`) once the learner has at least one visited lesson (or any recorded word in `snap.words`). Keep `#words` itself minimal: filter pills (`Missed` / `Unseen` / `Known` / `All`), primary batch-quiz CTA (`wordsToReview`, up to 12 words), and a clean lesson-grouped or flat list of words with a single known/missed toggle per row.

---

## 4. Implementation Test Plan

No existing source or test files were modified in this spike. When implementing `#words`, add unit coverage in the existing pure-TS test suites:

### `tests/words.test.ts`

1. **`scopedVocabulary` filtering**:
   - Returns `[]` for fresh progress (0 visited lessons, 0 recorded words).
   - Includes words whose introducing lesson has `visited: true` (via `progress.record({ type: 'step', lessonId, step: 0 })`), and excludes unvisited lessons.
   - Includes words present in `snap.words` even if their lesson is not marked `visited` (e.g., partial backup).
2. **`filterWords` accuracy**:
   - Correctly partitions `'missed'`, `'unseen'`, `'known'`, and `'all'` across a mixed `WordState` map.
3. **`wordsToReview` prioritization & batch cap**:
   - Returns `[]` when `locale === 'ar'`.
   - Prioritizes `'missed'` words (including dead-end words from `words.json` that never recur in later lessons) before `'unseen'` words.
   - Respects `REVIEW_WORD_LIMIT` (`12`) and never includes `'known'` words unless `filter: 'known'` is explicitly requested.
4. **Distractor invariant for arbitrary review subsets**:
   - Verify `catalog.wordItem(w, locale)` produces 4 unique choices even when passing single dead-end words from Unit 7 / Unit 9.

### `tests/session.test.ts`

1. **`WarmUpSession` review transitions**:
   - Reviewing a `'missed'` word and answering right on first try promotes it to `'known'` (and flips `isKnown(...)` to `true`).
   - Reviewing a `'known'` word and missing it on first try demotes it to `'missed'` (and flips `isKnown(...)` to `false`).
   - Answering right on retry after a first-try miss keeps `'missed'` unchanged.
2. **Router round-trip (`parseHash`)**:
   - `parseHash('#words')` returns `{ name: 'words' }` (and `#words-review` if a separate review route is chosen).

### Manual / UI Checks (for implementation PR)

- Verify `meaningLocale() === 'ar'` hides the Home entry and renders the `#options` guidance message on direct `#words` visit without throwing in `WarmUp.svelte`.
- Verify `TopBar` close button exits cleanly from a `#words` review session back to `#words` (not stuck on the same hash).
- Verify RTL/LTR alignment (`lang="ar" dir="rtl"` for Arabic words vs `meaning[locale]` direction) and `HelpToggle` / `Alt+L` mid-quiz behavior.

---

## 5. Open Questions for Maintainer Approval

1. **Home entry visibility rule**: Should `#words` appear on `Home.svelte` whenever `meaningLocale() !== 'ar'` (as soon as `visitedLessons > 0`), or only when `missedCount > 0 || visitedLessons > 0`, or only behind `#examples` / `#options` to keep Home strictly to 2 cards?
2. **Pool scope toggle ("All 263 words")**: Should `#words` strictly scope to visited lessons (+ recorded words), or also offer an optional toggle/chip to browse/quiz all 263 curriculum words?
3. **Toggle semantics (`'known' <-> 'missed'` vs `'unseen'` reset)**: Is a binary toggle (`progress.record({ type: 'word', wordId, correct })`, zero changes to `progress.ts` / `BackupV1`) sufficient, or should learners also be able to reset a word back to `'unseen'` (`undefined` in `nahw-words`)?
4. **Review route vs inline state**: Should starting a word review batch navigate to a dedicated hash route (`#words-review`, giving native browser Back support and reusing `TopBar`'s `back="words"` cleanly), or stay inline inside `#words` with an `onclose` prop on `WarmUp.svelte` / `TopBar.svelte`?
