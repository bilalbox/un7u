# اُنْحُ (Unhu, un7u)

A minimal, offline-first PWA for learning Arabic grammar, in Arabic or with
English or Indonesian explanations. It opens with a
unit of simple sentences, examples first, then follows the chapter order of *al-Ājurrūmiyyah* (with
definite and indefinite nouns, and inflected and fixed words, brought forward), then a unit on
sentences and phrases after Ibn Hishām's *Qawāʿid al-Iʿrāb*, and one on numbers: 52 short lessons in 10 units, 401 examples
parsed word by word (including 104 closing Qur'an and hadith examples), and 614 written questions, plus i'rab practice generated from the examples. A
separate section drills i'rab on 262 passages from the Qur'an, hadith, and proverbs and wise sayings
(895 words asked).

Built with Svelte 5, TypeScript 7.1 and Vite 8. It has no runtime dependencies and no server. Domain terms are defined in `GLOSSARY.md`.

## Run it

Needs Node 22.19 or later and [pnpm](https://pnpm.io).

```sh
pnpm install
npm run dev           # development server
npm test              # content and engine tests
npm run check         # type check
npm run build         # production build in .cloudflare/output/
npm run preview       # serve the build locally in the Workers runtime, service worker included
npm run build:single  # one self-contained HTML file in dist-single/ (no install, no service worker)
```

## Deploy it

The app is live at <https://un7u.23p.dev>, served by an assets-only Cloudflare Worker. `master` is the
production branch. Deploys are run by hand with the [`cf` CLI](https://developers.cloudflare.com/cf/):

```sh
npx cf auth login     # once
npm run deploy        # check, test, build and deploy
```

`cloudflare.config.ts` sets the Worker's name and domain; `public/_headers` sets its caching and
security headers. `sw.js` and the page are always checked for a new version, while files in `assets/`
have hashed names and are cached for five minutes, so that a "not found" met while a deploy spreads does not
stay in the browser. Later visits get them from the service worker.

Any other static host works too, from a subfolder if needed: upload
`.cloudflare/output/v1/workers/default/assets/`. HTTPS is required for offline use and installing.

## Content

Each lesson is a folder in `src/content/lessons/`, numbered in teaching order:

- `core.json` is **Arabic only**: title, matn, examples with i'rab, questions.
- `ar.json`, `en.json` and `id.json` hold the **explanations**: goal, cards, summary, and why each answer is right (`why`, by question id).
- `en.json` and `id.json` also provide word-by-word `glosses` (by example id: one string for each word, in order; what Arabic leaves unsaid is in brackets, e.g. `(is) light`), natural sentence `translations` (by example id, with `**…**` marking the focus word on authored examples, and verbatim QuranEnc / HadeethEnc translations on `closing: true` Qur'an and hadith examples), a `glossary` defining every `word.guide` role, status, and marker, and a `questions` entry for every question id.

Every example has a `tree`: the part of its syntax that shows the lesson's point, not a full parse. It
follows the conventions of the NoorBayan Quranic treebank (words in a row with their kind below, an arc
from each word to the one it depends on, brackets for phrases, hidden words in dashed boxes), and takes
no data from it. Arcs are coloured by i'rab state. `src/lib/tree.ts` places it and
`src/components/Tree.svelte` draws it; quizzes and drills never show it.

`matn` in `en.json` and `id.json` is a full translation of the lesson's matn, shown below the Arabic. Terms stay in
Arabic, and `«…»` quotes the author's own words exactly. `matnNote` is one line for the few passages that seem to
disagree with the lesson. These are machine translations (AI), as the
settings say (`sourcesNote`), and need a teacher's review.

Every lesson ends with a `summary` in each language file, made of tables, branching diagrams and
points. Its shape must be the same in every language.

Two optional fields in `core.json` change how a lesson runs. `early` marks a lesson that comes before
i'rab is taught, so no i'rab questions are built from its examples. `examplesFirst` shows the examples
before the rule; each language file then has a question to think about for each one (`notice`, by example id).

Write the genitive as خفض everywhere. The app says الجر unless the learner chooses الخفض in the settings:
`toJarr` in `src/lib/text.ts` converts it. The matn stays as its author wrote it, and typed answers accept both.

`src/content/types.ts` documents every field. Question types:

| type | what the learner does | how the answer is written |
| --- | --- | --- |
| `choice` | picks one of four | `correct` and `wrong` |
| `find` | taps a word in the sentence | the word between `*…*`; `[…]` marks the word asked about |
| `cloze` | fills blanks from a word bank | `{answer}`; `{^answer}` when blanks may be swapped |
| `type` | types the word | `{answer/another accepted answer}` |

Two more kinds are never written by hand: `labelsFor` in `src/lib/question/builders.ts` (exposed via `src/lib/question/catalog.ts`) builds them from the examples (`LabelQuestion`).
`roles` asks what each word of a sentence does, and `endings` asks for the final vowel of each word, given its role.
A sentence is left out where a second answer could be defended, such as the verb after a «ما» that may be a condition
or not. Each lesson quiz has one of each; before i'rab is taught, only the basic roles are asked.

Every kind has one line on how to answer it (`how` in `src/ui/`) and a short animation (`src/components/HowTo.svelte`),
which opens by itself until the learner has answered one question of that kind.

Typed answers ignore vowel marks and hamza seats, but `ال` and the letters that carry i'rab must be
right: `أخوك` is not `أخاك`.

Keep question ids stable, because saved progress refers to them. `npm test` checks every lesson for
at least 5 examples and 10 questions, one right answer per question, an explanation for each answer,
and that each word's final vowel agrees with its written i'rab. It also checks that every example word has a gloss.

## Words before the lesson

The examples and questions of all lessons are built from one list of 269 words, about two
thirds of them among the 5,000 most frequent in the Arabic list of
[FrequencyWords](https://github.com/hermitdave/FrequencyWords) (film subtitles), so that a learner meets new grammar
in words already known. A lesson asks for the meaning
of its new words (about five) before its first step (`src/screens/WarmUp.svelte`). The learner can skip it at any time, and it never locks the lesson or counts
towards completing it. Arabic has no translations, so it has no warm-up unless a help language is chosen.

`src/content/words.json` lists the words, each under the lesson that uses it first: `text` as it is shown
(no `ال`, no case ending), `forms` for the other forms the lessons use, and a `meaning` per language.
Particles, names, and the rare words of a rule or a quoted verse are left out; `tests/not-asked.json` names them.
`src/lib/words.ts` holds the stateless lookup and selection rules (while `src/lib/progress.ts` persists `WordState`):

- a word answered right at the first try is **known**, and its translation below the examples stays hidden
  until the word is tapped;
- a word that is missed is shown, asked again until it is right, and asked once more in the next lesson
  that uses it;
- a lesson with no words in the list would show every translation and ask nothing.

`npm test` checks that the examples and questions, and the explanations in translation, use only words from the list
(or from `not-asked.json`), that none is used before the lesson that teaches it, and that a lesson has at most 12
new words. When the endings decide a question («من
الذي سأل؟»), use two nouns that could both do the action, so that the meaning does not give the answer away.

## Showing the i'rab

A word shows the sign of its i'rab in the colour of its state.
`analyze()` in `src/lib/irab.ts` reads the written i'rab and finds what to colour, and `src/lib/signed.ts` computes the SVG layout:

- solid: the vowel mark or letter that is the sign
- hollow: a built word or attached pronoun that is only في محل
- a ring after the word: the sign is a dropped letter
- a dotted ring: the sign is implied (مقدر)

A phrase or clause that is في محل is left to the syntax trees. Browsers do not agree on how to colour one
mark of a word, so `build/shapes.ts` shapes every word with HarfBuzz when the app is built and
`src/components/Signed.svelte` draws the outlines over the real text. A word added to the content needs
nothing more; `npm test` checks that each sign named in an i'rab is found and drawn apart from the rest.

The colours are in `src/app.css`. On a light ground a coloured sign is also drawn a little thicker (`--sign-edge`),
because a thin mark is hard to tell from the dark ink around it.

## Searching the examples

`src/screens/Examples.svelte` finds sentences of the lessons by a word, its translation or a grammar term, and starts
practice on the ones it found (`buildPracticeQuiz` / `{ kind: 'practice' }` in `src/lib/session.ts`). It is made not to answer the quizzes:

- a result shows only the sentence and its lesson, never why it was found, and its i'rab appears word by word when tapped;
- a sentence that a written question asks about stays closed until that lesson is complete (`askedIn`);
- only sentences of lessons that were opened are practised.

The passages of the i'rab drills are listed after the sentences, and their translations (when an English or Indonesian language is active or chosen as Help Language) are searched too. Both their i'rab and their translation stay hidden until a word is tapped.

## I'rab drills

`src/content/drills/{quran,hadith,hikam}.json` hold the passages. Every word has its full `irab`; a
word that is asked also has:

- `role`: its place in the sentence (`verb` for a past or imperative verb);
- `needs`: the lessons that must be complete before it is asked;
- `by`: the index of the word that governs it, where one word does. Lesson examples use `by` too.

`drillItemFor` in `src/lib/question/builders.ts` turns a word into a question (built into sessions by `buildDrillQuiz` in `src/lib/session.ts`), and the kind changes each time it is seen: its place,
its governor, its sign, then the whole i'rab from a word bank. To add a passage, copy an existing one,
give it a new id, and run `npm test`.

Qur'an passages were checked letter by letter and vowel by vowel against the Tanzil text, and their
cases, moods and passives against the Quranic Arabic Corpus. Hadith wording was checked against the
named collections. The full i'rab of each word was written for this app and is worth a teacher's review.

`src/content/drills/{en,id}.json` hold the English and Indonesian translations of all 262 passages, keyed by passage `id` and shown only after answering (or in "See the إعراب of the passages" and after tapping a word in `#examples`). All translations are bundled offline:

- **Qur'an (English)**: Saheeh International / Noor International Center via [QuranEnc.com](https://quranenc.com/) (`english_saheeh` v1.1.2, verbatim via `?without_footnotes_symbols=1`).
- **Qur'an (Indonesian)**: Kementerian Agama RI via [QuranEnc.com](https://quranenc.com/) (`indonesian_affairs` v1.0.1, verbatim via `?without_footnotes_symbols=1`).
- **Hadith (English & Indonesian)**: 49 passages verbatim from [HadeethEnc.com](https://hadeethenc.com/) (`en` and `id`); the 7 passages not yet translated into both languages on HadeethEnc (`h6`, `h13`, `h17`, `h38`, `h40`, `h47`, `h55`) use published translations from *Sahih al-Bukhari* (tr. Muhammad Muhsin Khan), *Sahih Muslim* (tr. Abdul Hamid Siddiqui), and *Jāmiʿ at-Tirmidhī* (tr. Abu Khaliyl) via Sunnah.com, and *Ensiklopedi Hadits Kitab 9 Imam* (Lidwa Pustaka) / *Sunan at-Tirmidzi* in Indonesian.
- **Proverbs, wise sayings & poetry (`hikam`)**: app-authored passage-level translations.

QuranEnc and HadeethEnc translations are stored and displayed verbatim (no modification, addition, or deletion), kept free to end users, and credited here and in Settings.

Any passage can be tried before its lessons, from the drills page or from a search (`buildFreeDrill` / `{ kind: 'free' }` in `src/lib/session.ts`). A word whose `needs`
are not complete is marked "Not covered yet", and the lessons it needs are named with its answer
(`src/components/Caveat.svelte`), not before, because their titles would give it away. Such answers are not recorded.

As a question becomes known its sentence loses vowel marks (`fadeWord` in `src/lib/irab.ts`): first the word
endings, then everything but shadda. All marks come back after the answer. Learners can turn this off
in the settings.

## Languages

The app opens in the device's first language if it is translated into it, and otherwise in Arabic
(`normalizeSettings` / `deviceLocale` in `src/lib/display.ts`). A language chosen in the settings is kept from then on. In every language the terms, examples,
matn and i'rab stay in Arabic.

### Titles

Every title is in Arabic first. In a translated interface (or with the help language on) what it means stands below it,
smaller and muted; in Arabic it stands alone. This holds for all of them alike: screens, units, lessons, explanation
cards, the parts of a lesson (matn, summary, syntax tree, terms), drill collections and modes, quizzes, reviews and results.

- Show a title with `src/components/Title.svelte`, never as a bare string. Inside a sentence or a list of links use
  `inline`, which puts the translation in brackets after the Arabic.
- Get it from `uiTitle`, `lessonTitle`, `unitTitle` or `cardTitle` (`src/ui/index.ts`). The Arabic is always from
  `src/ui/ar.ts`, `core.json`, `UNITS` or `ar.json`; the translation from the other dictionaries, `src/content/titles.json`
  (lessons and units) or the card in `<locale>.json`.
- The translation says what the title means in plain words, as `glossary.json` does. It does not repeat the Arabic above it,
  though a grammar term may stay in Arabic within it (`The signs of إعراب`).
- The browser tab has both in one line (`screenTitle` in `src/ui/title.ts`).

What is not a title stays in the language of the interface alone: buttons, field labels and the headings inside the settings,
messages, questions, and counts such as "Example 1 of 7". There the Qur'an, hadith and proverbs are named in that language too.

### Wording

One thing has one name, the same in the interface, the lessons and `glossary.json`:

| Arabic | English | Indonesian |
| --- | --- | --- |
| الموقع (فاعل، خبر…) | role | fungsi |
| الحالة (رفع، نصب…) | case | status |
| العلامة | marker, sign | tanda |
| المراجعة | review | pengulangan |

"State" and "keadaan" are left for what a حال describes. Grammar terms are written in Arabic script (`إعراب`, `فتحة`), not
in Latin letters, and an Indonesian suffix is not joined to one (`إعراب kata itu`, not `إعرابnya`).

### Arabic with a help language

A learner in Arabic can choose English or Indonesian as a help language. A button in the header of every screen
(`src/components/HelpToggle.svelte`, or Alt+L) then shows the whole page in it, until the next step, question or screen.
Without a help language Arabic is as it always was, and the header scrolls away; with one it stays in view.

`src/lib/display.svelte.ts` (over `src/lib/display.ts`) keeps apart what is chosen and what is shown:

- `settings.locale` and `settings.help` are the choices, and are saved. Use them only to change them.
- `shownLocale()` is the language of the page now. Text, digits and direction follow it; it is never saved.
- `pageLocales()` are the languages the page may be shown in; both are loaded (`loadExplanations`), so that a switch loads nothing.
- `meaningLocale()` is the language of the warm-up. The search looks in all of `pageLocales()`.

A switch must not draw a question again, or what was picked, placed or typed would be lost. So `createAttempt` (`src/lib/question/attempt.ts`) shuffles
places, not texts: the choices, blanks and bank words of a question stand in the same order in every language file.
Questions built by the app use serializable `QuestionPrompt` unions (`src/lib/question/types.ts`) resolved by `resolvePrompt` (`src/ui/index.ts`), so that they follow the page.
`npm test` checks the order as far as it can: the number of choices, the blanks, and any choice left in Arabic.

To add another language, such as French (`fr`):

1. Copy `en.json` to `<locale>.json` (e.g. `fr.json`) in each lesson folder and translate the values, keeping the keys, the number of cards, one gloss for each example word, and the shape of `summary`. Every non-Arabic lesson file must include `goal`, `cards`, `summary`, `glosses`, `translations` (with `**…**` focus markup), `glossary` (for every `word.guide` role, status, and marker), `why`, and a `questions` entry for every question id. Add the `meaning` of each word in `src/content/words.json` and of each lesson and unit title in `src/content/titles.json`, and add `src/content/drills/<locale>.json` with translations for every drill passage id.
2. Update `src/content/index.ts`: add the new code to the `import.meta.glob('./lessons/*/{ar,en,id}.json', ...)` and `import.meta.glob('./drills/{en,id}.json', ...)` patterns and to the `locales` array.
3. Copy `src/ui/en.ts` to the new locale file under `src/ui/` (e.g. `src/ui/<locale>.ts`), register it in `src/ui/index.ts` with the language's name, and add its `helpShow` entry to every file in `src/ui/`.
4. Add the code to `Locale` in `src/content/types.ts` and to the expected locale lists in `tests/content.test.ts`, `tests/words.test.ts`, and `tests/help.test.ts`.

The language joins the choices in the settings, also as a help language: add its `helpShow` name to every file in `src/ui/`.
Keep the choices of a question in the order of `core.json`. Devices in that language start in it, as soon as one
file exists: add the lessons and the interface text together. Lessons without a file fall back to Arabic.
`npm test` checks that every lesson is complete and that blanks still accept the same answers.

Inside a left-to-right sentence, `mixed` and `clozeGroups` set each Arabic run apart, so write `«…»`
around whole phrases and sentences to keep them together. Between two Arabic phrases, `/`, ` … ` and ` + ` join them
into one that reads right to left (`خَالِدًا / خَالِدٌ`, `فعل + فاعل`); any other mark (`,` `:` `—` `→`) belongs to
the sentence, so `كِتَابٌ → كِتَابُ` runs left to right. In a component, show such text with `Mixed` or `Rich`, never as
a bare string. Answers to choice questions are shuffled:
never refer to them as "the first" or "the second" in `why`.

## Reporting a mistake

One small link stands at the foot of every screen, below everything else (`src/components/ReportLink.svelte`, drawn
once in `src/App.svelte`). It opens an email to the developer in the learner's own email app, filled in with the app
version and commit, the screen, what is on it, the language and display settings, whether an offline copy is stored and
progress is saved, the window size and the browser, and ends with a line to replace with what is wrong. The email is
written in the chosen interface language (the details in English), and a search is in it too when reporting from one.

Nothing is sent until the learner sends it, and no progress is included. A new screen gets the link by itself; it may add
`src/components/ReportAbout.svelte` to say what is on it, and how much room a panel pinned to the bottom needs.

## Storage

See `docs/adr/0001-split-browser-storage.md` for why browser persistence is split across IndexedDB v1 and `localStorage`:

- IndexedDB (`nahw`, schema v1): one record per question (spaced-repetition box, next due date) and per lesson.
- localStorage (`nahw-settings`): theme, text size, term, explanation language and whether it was chosen, help language. Raise `version`
  when a default changes, because the defaults are saved too.
- localStorage (`nahw-hints`): the kinds of question whose animation no longer opens by itself, and the tips already given.
- localStorage (`nahw-words`): which words of the warm-ups are known or missed. It is apart from IndexedDB so that
  an earlier version of the app can still open the progress.
- Cache Storage (`nahw-<version>`): the whole app, filled on the first visit by `src/sw.ts`. When a
  new build is deployed, the app offers to update on the home screen. An update copies the files of `assets/`
  that did not change from the version before, and downloads the rest.

Missed questions are due at once. After each success the wait grows: 1, 3, 7, 16, then 35 days.
A lesson is complete at 80% right on the first try, whether it was read or tested out of, and mastered when its
mastery is full.

Mastery (`computeMastery` inside `openLearnerProgress` in `src/lib/progress.ts`) is worked out from the same records, so nothing more is saved.
Each question or passage word counts a third for each step up to the 7-day one, and nothing again after a miss. Half
of a lesson's mastery is the average of its written questions; the other half is its words in the i'rab drills (the
words whose `needs` name it). It is full at 20 known words, or more words known less well, or all of them where
there are fewer. Lessons that no drill word needs count their questions alone.
The home screen shows it for each lesson, each unit and the whole app, and every session ends with the lessons it
raised most.

## Fonts

Scheherazade New and IBM Plex Sans Arabic, both under the SIL Open Font License.

Plex is for the interface and Scheherazade for the Arabic that is studied. Sizes are roles in `src/app.css`: `--text-*`
for the first and `--naskh-*` for the second. `src/components/Tree.svelte` measures its words, so it repeats two of them.
