# Spike: Lesson-Targeted I'rab Drill Sessions

- **Status**: Proposed (Design & Data Spike)
- **Planned at**: commit `2578ae8` (2026-12-27)
- **Related code**:
  - `src/lib/progress.ts` (`computeMastery`, `missingFor`)
  - `src/lib/question/catalog.ts` (`drillKeysForLesson`, `drillItem`)
  - `src/lib/session.ts` (`SessionMode`, `buildDrillQuiz`, `PracticeSession`)
  - `src/lib/router.svelte.ts` (`Route`, `Path`, `parseHash`)
  - `src/App.svelte`, `src/screens/Quiz.svelte`, `src/screens/Lesson.svelte`, `src/screens/Home.svelte`

---

## 1. Goal & Motivation

In `src/lib/progress.ts` (`computeMastery`, lines 212–218), a lesson's **Mastery** is computed as:

```ts
const written = curriculum.authoredKeys(lesson.id).map(strength);
const own = written.length ? sum(written) / written.length : 0;
const drillKeys = curriculum.drillKeysForLesson(lesson.id);
if (!drillKeys.length) return own;
const practice = Math.min(1, sum(drillKeys.map(strength)) / Math.min(ENOUGH_WORDS, drillKeys.length));
return (own + practice) / 2;
```

where `ENOUGH_WORDS = 20`, `MASTERED = 3` (Leitner box threshold for `strength(key) === 1`), and `PASS = 0.8`.

For the **29 of 51 lessons** that appear in at least one `DrillWord.needs`, **50% of total Mastery comes from Drill Passage words** (`drill/<passageId>/<wordIndex>`). Completing a lesson's authored quiz (`own`) can reach at most **50% Mastery** (`status: 'done'`), never `100%` (`status: 'mastered'`).

`QuestionCatalog` already indexes and exposes `drillKeysForLesson(lessonId)` (`src/lib/question/catalog.ts:44–49, 103–105`), yet today learners can only launch:
- Collection-wide drills (`#drill-quran`, `#drill-hadith`, `#drill-hikam` via `#drills`), which mix all unlocked lessons and dilute practice toward any single lesson's Mastery cap; or
- Search-filtered free drills (`#try-found?q=...` via `#examples`), which are not keyed by lesson prerequisite or Mastery target.

Adding a **lesson-targeted i'rab drill** (`buildLessonDrill`) lets learners drill directly on the open Drill Passage words tied to a specific lesson using the existing `drill/<passageId>/<wordIndex>` progress keys, Leitner ranking, and `PER_PASSAGE = 4` / `DRILL_SIZE = 10` session packing.

---

## 2. Curriculum Data Table (Live Audit)

Measured directly against `src/content/lessons/*/core.json` and `src/content/drills/{quran,hadith,hikam}.json`:

- **Total lessons**: `51` (`29` appear in at least one `DrillWord.needs`; `22` have `0` drill words: lessons `#1–10`, `#12`, `#19`, `#28`, `#42–43`, `#45–51`).
- **Total Drill Passages**: `262` (`quran`: `154`, `hadith`: `56`, `hikam`: `52`).
- **Total askable drill words** (`w.role !== undefined`): `895` (`quran`: `490`, `hadith`: `222`, `hikam`: `183`).
- **Integrity checks**: `0` words have `needs` without `role`; `0` `needs` entries reference a missing/unknown lesson ID; `0` lesson IDs collide with `'quran' | 'hadith' | 'hikam'`.
- **Sum of per-lesson `totalWords`** (counting words with multiple `needs` under each needed lesson): `1,594`.

### Per-Lesson Drill Word Coverage & Multi-Prerequisite Blocking

- **`unlockedAtLesson`**: drill words needing this lesson whose *all* `needs` are at or earlier than this lesson in teaching order (i.e., immediately unlocked once lessons `1..N` are done).
- **`needsLaterLesson`**: drill words needing this lesson that also list at least one *later* lesson in `needs` (blocked right after completing lesson `N` in order).

| # | Lesson ID | Title | Unit | Total Words | Sole Need | Unlocked at Lesson | Needs Later Lesson | Distinct Passages | Split (Q / H / Hik) | Later Lessons Blocking (count) |
|---:|---|---|---:|---:|---:|---:|---:|---:|---|---|
| 11 | `irab` | الإِعْرَابُ الظَّاهِرُ وَالمُقَدَّرُ | 2 | 70 | 0 | 0 | 70 | 59 | 34 / 22 / 14 | `la` (26), `mubtada` (17), `munada` (11), `maful-bih` (7), `idafa` (4), `istithna` (2), `tawkid` (1), `badal` (1), `fail` (1) |
| 13 | `raf-damma` | الرَّفْعُ بِالضَّمَّةِ | 3 | 203 | 0 | 0 | 203 | 131 | 78 / 67 / 58 | `mubtada` (82), `afal` (44), `fail` (40), `inna` (10), `naib` (8), `kana` (7), `atf` (4), `naat` (4), `tawkid` (2), `badal` (1), `la` (1) |
| 14 | `raf-niyaba` | الرَّفْعُ بِالوَاوِ وَالأَلِفِ وَالنُّونِ | 3 | 20 | 0 | 0 | 20 | 19 | 16 / 2 / 2 | `afal` (9), `mubtada` (4), `kana` (2), `fail` (2), `tawkid` (1), `atf` (1), `naib` (1) |
| 15 | `nasb-fatha` | النَّصْبُ بِالفَتْحَةِ | 3 | 248 | 0 | 0 | 248 | 160 | 169 / 48 / 31 | `maful-bih` (86), `masdar` (21), `zarf` (19), `nawasib` (19), `inna` (16), `maful-liajlih` (14), `atf` (14), `hal` (12), `istithna` (10), `naat` (7), `kana` (7), `tamyiz` (6), `munada` (6), `tawkid` (6), `badal` (5) |
| 16 | `nasb-niyaba` | مَا يَنُوبُ عَنِ الفَتْحَةِ | 3 | 31 | 0 | 0 | 31 | 29 | 23 / 5 / 3 | `maful-bih` (7), `nawasib` (5), `hal` (4), `munada` (4), `istithna` (3), `tawkid` (3), `atf` (2), `inna` (1), `kana` (1), `masdar` (1) |
| 17 | `khafd` | عَلَامَاتُ الخَفْضِ | 3 | 197 | 92 | 92 | 105 | 135 | 105 / 44 / 48 | `idafa` (79), `naat` (12), `badal` (6), `atf` (4), `tawkid` (4) |
| 18 | `jazm` | عَلَامَتَا الجَزْمِ | 3 | 22 | 0 | 0 | 22 | 18 | 14 / 6 / 2 | `jawazim` (22) |
| 20 | `afal` | أَنْوَاعُ الأَفْعَالِ وَأَحْكَامُهَا | 4 | 150 | 97 | 150 | 0 | 131 | 72 / 39 / 39 | — |
| 21 | `nawasib` | نَوَاصِبُ المُضَارِعِ | 4 | 24 | 0 | 24 | 0 | 20 | 18 / 2 / 4 | — |
| 22 | `jawazim` | جَوَازِمُ المُضَارِعِ | 4 | 22 | 0 | 22 | 0 | 18 | 14 / 6 / 2 | — |
| 23 | `fail` | الفَاعِلُ | 5 | 43 | 0 | 43 | 0 | 40 | 25 / 8 / 10 | — |
| 24 | `naib` | نَائِبُ الفَاعِلِ | 5 | 16 | 7 | 16 | 0 | 10 | 9 / 6 / 1 | — |
| 25 | `mubtada` | المُبْتَدَأُ وَالخَبَرُ | 5 | 103 | 0 | 103 | 0 | 62 | 25 / 39 / 39 | — |
| 26 | `kana` | كَانَ وَأَخَوَاتُهَا | 5 | 17 | 0 | 17 | 0 | 12 | 16 / 1 / 0 | — |
| 27 | `inna` | إِنَّ وَأَخَوَاتُهَا | 5 | 27 | 0 | 27 | 0 | 18 | 8 / 16 / 3 | — |
| 29 | `naat` | النَّعْتُ | 6 | 23 | 0 | 23 | 0 | 21 | 15 / 6 / 2 | — |
| 30 | `atf` | العَطْفُ | 6 | 25 | 0 | 25 | 0 | 23 | 20 / 5 / 0 | — |
| 31 | `tawkid` | التَّوْكِيدُ | 6 | 17 | 0 | 17 | 0 | 16 | 13 / 3 / 1 | — |
| 32 | `badal` | البَدَلُ | 6 | 13 | 0 | 13 | 0 | 13 | 11 / 2 / 0 | — |
| 33 | `maful-bih` | المَفْعُولُ بِهِ | 7 | 100 | 0 | 100 | 0 | 89 | 60 / 20 / 20 | — |
| 34 | `masdar` | المَصْدَرُ | 7 | 22 | 0 | 22 | 0 | 21 | 17 / 5 / 0 | — |
| 35 | `zarf` | ظَرْفُ الزَّمَانِ وَظَرْفُ المَكَانِ | 7 | 19 | 0 | 19 | 0 | 19 | 12 / 2 / 5 | — |
| 36 | `hal` | الحَالُ | 7 | 16 | 0 | 16 | 0 | 16 | 12 / 3 / 1 | — |
| 37 | `tamyiz` | التَّمْيِيزُ | 7 | 6 | 0 | 6 | 0 | 6 | 5 / 1 / 0 | — |
| 38 | `istithna` | الاِسْتِثْنَاءُ | 7 | 15 | 0 | 15 | 0 | 15 | 11 / 3 / 1 | — |
| 39 | `la` | لَا النَّافِيَةُ لِلْجِنْسِ | 7 | 27 | 0 | 27 | 0 | 20 | 13 / 10 / 4 | — |
| 40 | `munada` | المُنَادَى | 7 | 21 | 0 | 21 | 0 | 20 | 15 / 5 / 1 | — |
| 41 | `maful-liajlih` | المَفْعُولُ مِنْ أَجْلِهِ | 7 | 14 | 0 | 14 | 0 | 14 | 10 / 2 / 2 | — |
| 44 | `idafa` | المَخْفُوضُ بِالإِضَافَةِ | 8 | 83 | 0 | 83 | 0 | 74 | 39 / 16 / 28 | — |

### Key Observations & Edge Cases

1. **Zero words unlocked upon completion in order (6 lessons, all in Units 2–3)**:
   `irab` (#11, 70 words), `raf-damma` (#13, 203), `raf-niyaba` (#14, 20), `nasb-fatha` (#15, 248), `nasb-niyaba` (#16, 31), and `jazm` (#18, 22) all teach *case/sign* concepts rather than syntactic roles. Every drill word requiring them also requires a syntactic-role lesson from Units 4–8 (for instance, all 22 `jazm` words also need `#22 jawazim`). Immediately after completing one of these 6 lessons in teaching order, `0` words are unlocked for it.
2. **Partial unlock in Unit 3 (1 lesson)**:
   `khafd` (#17) unlocks `92` prepositional/particle words (`soleNeed = 92`) immediately upon completion; the other `105` words wait on Unit 6 (`naat`, `atf`, `badal`, `tawkid`) or Unit 8 (`idafa`, 79 words).
3. **100% unlocked upon completion in order (all 22 Unit 4–8 lessons)**:
   For every lesson from `#20 afal` through `#44 idafa`, `needsLaterLesson === 0` (`unlockedAtLesson === totalWords`). Note that `20` of these `22` lessons have `soleNeed === 0` (meaning they co-require an *earlier* Unit 2–3 lesson such as `raf-damma`, `nasb-fatha`, or `khafd`); learners following normal teaching order already satisfy those earlier prerequisites, whereas learners who skip/test out of a later lesson may still have missing earlier prerequisites.
4. **Smallest word pools (no 1–3 word lessons)**:
   The smallest pool is `#37 tamyiz` (`6` words across `6` passages), followed by `#32 badal` (`13`), `#41 maful-liajlih` (`14`), `#38 istithna` (`15`), `#24 naib` (`16`), `#36 hal` (`16`), `#26 kana` (`17`), and `#31 tawkid` (`17`). All `8` lessons with `< 20` words use `drillKeys.length` as the denominator in `computeMastery` (`Math.min(ENOUGH_WORDS, drillKeys.length)`), so every unlocked word contributes to Mastery.
5. **Max matching words per passage**:
   Across all 262 passages, at most `6` words in a single passage target the same lesson (`raf-damma` and `mubtada` each peak at `6`), so `PER_PASSAGE = 4` prevents a single long passage from dominating a 10-item session without starving smaller lessons.

---

## 3. Proposed API & Routing Contract

### 3.1 `SessionMode` & `BackPath` (`src/lib/session.ts`)

**Variant choice**:
- Option 1 (recommended): Add a discriminated variant `{ readonly kind: 'lesson-drill'; readonly lesson: Lesson }` to `SessionMode`.
- Option 2: Extend `{ readonly kind: 'drill'; readonly collection?: Collection; readonly lesson?: Lesson }`.

*Why Option 1*: Every `switch (mode.kind)` in `session.ts` (`buildItemsForMode`, `backPathOf`) and `Quiz.svelte` (`title`, `emptyNote`, `doneNote`, end-screen actions) stays exhaustively type-checked with no optional-field checks or invalid states (`collection` and `lesson` both set or both omitted).

```ts
export type SessionMode =
  | { readonly kind: 'lesson'; readonly lesson: Lesson }
  | { readonly kind: 'lesson-drill'; readonly lesson: Lesson }
  | { readonly kind: 'review' }
  | { readonly kind: 'drill'; readonly collection: Collection }
  | { readonly kind: 'free'; readonly from: Collection | 'found'; readonly query?: string }
  | { readonly kind: 'practice'; readonly query?: string };

export type BackPath = '' | 'drills' | 'examples' | `examples?q=${string}` | `lesson-${string}`;
```

**`backPath` trade-off**:
- `''` returns to Home, losing the learner's place inside the lesson or quiz flow they came from.
- `` `lesson-${lesson.id}` `` (recommended) returns via `TopBar`'s close button to `#lesson-${lesson.id}` (which is one tap from `#home`), while the Quiz end screen still offers a secondary quiet `#home` link alongside "Back to lesson" / "Practise again".

### 3.2 Builder Algorithm `buildLessonDrill(lesson, deps)` (`src/lib/session.ts`)

```ts
/** Counts how many Drill Passage words needing `lesson` currently have all prerequisites done. */
export function openLessonDrillCount(lesson: Lesson, progress: LearnerProgress): number

/** Builds up to DRILL_SIZE (10) i'rab items from unlocked Drill Passage words needing `lesson`. */
export function buildLessonDrill(lesson: Lesson, deps: SessionBuildDeps): Item[]
```

1. **Candidate pool**: Iterate `(Object.entries(drills) as [Collection, Passage[]][])`, matching every `(collection, passage, wordIndex)` where `w.role !== undefined && (w.needs?.includes(lesson.id) ?? false)`.
2. **Incomplete-prerequisite policy (Strict vs. Hybrid)**:
   - **Strict (recommended)**: Keep only words with `deps.progress.missingFor(w).length === 0`. Every item has no `early` caveat, so `PracticeSession.answer()` records every first-try answer and grows `lesson`'s Mastery.
   - **Hybrid alternative**: Prefer `missingFor(w).length === 0` first; if `0` unlocked words exist (the 6 Unit 2–3 lessons when completed in order), fall back to blocked words with `early = missingFor(w)`. However, `PracticeSession.answer()` (`src/lib/session.ts:340`) skips `progress.record()` whenever `item.early?.length` is non-empty, so a fallback session would show `<Caveat>` on every item and yield **+0% Mastery** — confusing when the learner explicitly clicked to practise for lesson Mastery.
   - **Recommended pairing**: Use **Strict** in `buildLessonDrill`, hide/omit the drill entry point when `openLessonDrillCount(lesson, progress) === 0`, and if someone visits `#drill-lesson-<id>` directly while locked (`queue.total === 0`), render an informative empty state (and optionally the missing prerequisite lesson links, similar to `Drills.svelte`'s `unlock` prompt).
3. **Ranking, packing, and keys** (matching `buildDrillQuiz` in `src/lib/session.ts:144–179`):
   - Flatten all passages across `quran`, `hadith`, `hikam` with their `collection`, shuffle via `cat.shuffle(..., deps.rng)`.
   - Per passage, collect `open` indices (`w.role && w.needs?.includes(lesson.id) && deps.progress.missingFor(w).length === 0`).
   - Compute `best = Math.min(...open.map((n) => rank(passage, n)))` where `rank` comes from `deps.progress.question(cat.keyOf({ kind: 'drill', passageId: passage.id, wordIndex: n })).rank` (`0` = due, `1` = unseen, `2` = scheduled).
   - Take `open.filter((n) => rank(passage, n) === best)`, shuffle, slice to `PER_PASSAGE = 4`, and sort ascending by `wordIndex`.
   - Sort passages by `a.best - b.best || b.words.length - a.words.length`.
   - Greedily pack passages up to `DRILL_SIZE = 10` (skipping a passage if `items.length && items.length + words.length > DRILL_SIZE`), constructing each item with `cat.drillItem(collection, passage, n, { seen, level: levelOf(key), knownRoles: snap.knownRoles, rng: deps.rng })`.
   - Progress keys remain `drill/<passageId>/<wordIndex>` — **zero changes** to `storage.ts`, `progress.ts`, or backup v1 JSON format.

### 3.3 Router (`src/lib/router.svelte.ts`)

Verified programmatically across all `51` lessons: no lesson `id` equals `'quran'`, `'hadith'`, or `'hikam'`.

**Hash route comparison**:
- `#lesson-drill-<id>` **collides** with the existing `/^(lesson|quiz)-(.+)$/.exec(path)` rule at `src/lib/router.svelte.ts:43`: unless ordered strictly before it, `lesson-drill-hal` parses as `{ name: 'lesson', id: 'drill-hal' }` and falls through to `ui.notFound`.
- `#drill-lesson-<id>` (**recommended**) sits cleanly under the `drill-*` namespace, does not match `/^(lesson|quiz)-(.+)$/`, and does not match `/^drill-(quran|hadith|hikam)$/` (preserving future safety even if a lesson were ever added with a collection-like ID).

```ts
export type Route =
  | ...
  | { readonly name: 'drill'; readonly collection: Collection }
  | { readonly name: 'lesson-drill'; readonly id: string }
  | { readonly name: 'options' };

export type Path =
  | ...
  | `drill-${Collection}`
  | `drill-lesson-${string}`
  | `lesson-${string}`
  | `quiz-${string}`;
```

In `parseHash(raw)` (before or alongside `drill`):
```ts
const lessonDrill = /^drill-lesson-(.+)$/.exec(path);
if (lessonDrill) return { name: 'lesson-drill', id: lessonDrill[1]! };
```

### 3.4 `src/App.svelte`

Because `lesson-drill` carries `readonly id: string`, the existing derived lookup:
```ts
const lesson = $derived('id' in at ? getLesson(at.id) : undefined);
```
already resolves `lesson` and guards unknown IDs with `ui.notFound`. Only one branch is added inside the `{#if}` chain:
```svelte
{:else if at.name === 'lesson-drill'}
  <Quiz mode={{ kind: 'lesson-drill', lesson }} />
```

### 3.5 `src/screens/Quiz.svelte` & `src/ui/{ar,en,id}.ts`

**`Quiz.svelte` switches on `mode.kind`**:
- `title`: `case 'lesson-drill': return term(mode.lesson.title);`
- `emptyNote`: `case 'lesson-drill': return ui.lessonDrillLocked;` (or reuse `ui.drillsLocked` if keeping copy minimal; dedicated key allows explaining that remaining words depend on other lessons)
- `doneNote`: `case 'lesson-drill': return ui.drillDone;` (reuses existing copy: `"The words you have practised will come back in review with fewer vowel marks."`)
- End screen actions (`mode.kind === 'lesson-drill'`):
  - Primary button: `<button class="button" onclick={restart}>{ui.drillAgain}</button>`
  - Secondary button: `<a class="button quiet" href="#lesson-{mode.lesson.id}">{ui.backToLesson}</a>`
  - Tertiary link: `<a class="button quiet" href="#home">{ui.home}</a>`
- Empty screen (`queue.total === 0`): link to `#{session.backPath}` (`#lesson-${lesson.id}`) with `{ui.backToLesson}` when `session.backPath.startsWith('lesson-')`.

**Required `src/ui/{ar,en,id}.ts` keys** (`Strings = typeof ar`):
1. `practiseLesson`: CTA label to launch a lesson-targeted drill (e.g., EN `"Practise in passages"`, AR `"تدرّب في النصوص"`, ID `"Latih dalam teks"`).
2. `backToLesson`: Return button on empty/end screens (e.g., EN `"Back to the lesson"`, AR `"إلى الدرس"`, ID `"Kembali ke pelajaran"`).
3. `lessonDrillLocked` (optional if reusing `ui.drillsLocked`): Empty-state note when `0` words are open for that lesson yet (e.g., EN `"No passage words for this lesson are open yet. Complete the other lessons they need first."`, AR `"لم تُفتح كلمات هذا الدرس في النصوص بعد. أتمّ الدروس الأخرى التي تحتاج إليها أولًا."`, ID `"Belum ada kata teks yang terbuka untuk pelajaran ini. Selesaikan dulu pelajaran lain yang dibutuhkannya."`).

---

## 4. UX Entry Point Trade-offs

| Option | Placement | Condition to Show | Pros | Cons |
|---|---|---|---|---|
| **A** | Quiz completion screen (`src/screens/Quiz.svelte`) | `mode.kind === 'lesson' && session.passed && openDrillCount > 0` | Catches immediate momentum right after passing; learner sees Mastery at ~50% and can push it higher right away; keeps `"Next lesson"` primary or secondary cleanly. | Unreachable for learners who already passed the lesson earlier and now browse back from Home to raise Mastery. |
| **B** | Lesson opening screen (`src/screens/Lesson.svelte`, `at === 0`) | `lp.done && lp.mastery < 1 && openDrillCount > 0` | Serves returning learners revisiting a `done` (`50%–99%`) lesson from Home without forcing them to repeat the reading/quiz flow. | Misses the post-quiz moment unless the user navigates back to the lesson first. |
| **C (Recommended)** | **Both A + B** | Same guards (`openDrillCount > 0`, and `session.passed` in A / `lp.done && lp.mastery < 1` in B) | Covers both user journeys (post-quiz continuation and returning from Home) with two small conditional links (`<a href="#drill-lesson-{lesson.id}">`), zero new screens, and zero extra state. | Needs crisp button hierarchy in both places (`quiet` on Quiz end when `following` exists; `quiet` below `resume`/`start` on Lesson opening). |

### Why Home Lesson Rows (`src/screens/Home.svelte`) Stay Clean

In `src/screens/Home.svelte` (lines 105–120), each lesson row is a single full-width `<a href="#lesson-{lesson.id}">` containing the lesson number, Arabic title, Mastery `<Bar>`, and status icon (`new` / `started` / `done` / `mastered`). Adding a second interactive drill button inside 29 of the 51 rows would:
- Create nested/adjacent small touch targets inside a dense 51-row list;
- Duplicate `#drills` and the Lesson screen's role as the detail hub for a lesson;
- Visually clutter the curriculum outline for lessons whose drill words are still locked (`irab`, `raf-damma`, `raf-niyaba`, `nasb-fatha`, `nasb-niyaba`, `jazm`).

---

## 5. Test Plan for Implementation

When implementing this spike, add deterministic unit tests (no DOM needed) to:

1. **`tests/session.test.ts`**:
   - **Route round-trip**: `parseHash('#drill-lesson-hal')` → `{ name: 'lesson-drill', id: 'hal' }`; verify no collision with `#lesson-hal`, `#quiz-hal`, or `#drill-quran` / `#drill-hadith` / `#drill-hikam`.
   - **Builder filtering & packing**:
     - With prerequisites for `hal` completed (`fil-fail`..`hal` passed, or specifically `nasb-fatha` + `hal` passed), `openPracticeSession({ kind: 'lesson-drill', lesson: getLesson('hal')! }, ...)` returns `10` items (`DRILL_SIZE`), every item has `item.key.startsWith('drill/')`, every underlying `DrillWord.needs` includes `'hal'`, `item.early` is undefined/empty, `backPath === 'lesson-hal'`, and at most `PER_PASSAGE` (4) items come from any single passage.
     - With `nasb-fatha` NOT passed (strict gate), `buildLessonDrill(getLesson('hal')!, ...)` returns `[]` (`queue.total === 0`).
     - Small-pool edge case: `tamyiz` (`6` words total) returns `6` items (`<= DRILL_SIZE`) without error or padding with unrelated words.
     - Unit 2–3 blocked case: `jazm` completed alone (`jawazim` not passed) returns `[]` (`queue.total === 0`); once `jawazim` is also passed, `buildLessonDrill` returns `10` items from the `22` `jazm` words.
   - **Due-first ranking**: Marking one `hal` drill word as missed/due (`rank = 0`) prioritizes its passage ahead of unseen (`rank = 1`) and scheduled (`rank = 2`) words.
2. **`tests/mastery.test.ts`**:
   - **End-to-end Mastery progression through `lesson-drill` session**: Pass `nasb-fatha` and `hal`, master `hal` authored questions (`mastery === 0.5`), run `openPracticeSession({ kind: 'lesson-drill', lesson: getLesson('hal')! }, ...)` answering all `10` items right on first try, advance across Leitner wait days (`+1`, `+3` days) with fresh `openPracticeSession` / answers, and verify `hal` Mastery rises above `0.5` and reaches `1.0` (`status === 'mastered'`) once all `16` `hal` drill words reach box `>= 3` (`MASTERED`).

---

## 6. Open Questions for Maintainer Approval

1. **Empty / locked drill policy for Unit 2–3 lessons (`irab`, `raf-*`, `nasb-*`, `jazm`)**:
   Confirm **Strict** (hide CTA when `openLessonDrillCount === 0`, show missing-prerequisite empty state on direct `#drill-lesson-<id>`) vs. **Hybrid** (fall back to non-recording `early` `<Caveat>` words when `0` open words exist).
2. **Lesson opening visibility**:
   Should Option B appear only when `lp.done && lp.mastery < 1` (recommended, to keep unstarted/in-progress lessons focused on reading -> quiz), or whenever `openLessonDrillCount > 0` (even before the lesson quiz is passed, e.g. via earlier lessons)?
3. **Quiz end-screen button hierarchy**:
   On `Quiz.svelte` when `session.passed && following && openDrillCount > 0`, should `"Next lesson"` remain the sole solid primary `.button` with `"Practise in passages"` and `"Repeat the quiz"` styled `.button.quiet`, or should `"Practise in passages"` take primary emphasis?
4. **Small-pool completion behavior (`tamyiz` = 6 words)**:
   Confirm `buildLessonDrill` capping at the `6` distinct `tamyiz` words (`queue.total === 6`) rather than repeating passages or mixing in other Unit 7 lessons.
