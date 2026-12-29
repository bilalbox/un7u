# Unhu (اُنْحُ)

Offline-first Arabic grammar learning app covering *al-Ājurrūmiyyah* and Ibn Hishām's *Qawāʿid al-Iʿrāb* in Arabic, English, and Indonesian.

## Curriculum & Content

**Curriculum**:
The complete ordered body of **Lessons**, **Drill Passages**, **Warm-Up** vocabulary, and the relationships between their questions and quiz spoilers.
_Avoid_: Catalog, content store, dataset

**Lesson**:
A single grammar topic in teaching order, containing a classical **Matn**, parsed **Examples**, authored questions, and a structured summary.
_Avoid_: Chapter, unit (a unit groups multiple **Lessons**)

**Matn**:
The classical Arabic grammar text quoted verbatim for a **Lesson**, accompanied by a translation in non-Arabic locales.
_Avoid_: Rule text, passage (reserve **Drill Passage** for i'rab drills)

**Example**:
A parsed Arabic sentence belonging to a **Lesson**, with word-by-word **I'rab Analysis**, syntax tree, and word-by-word glosses.
_Avoid_: Sample, sentence item

**Drill Passage**:
A short passage from the Qur'an, hadith, or proverbs and wise sayings whose words are practised for i'rab across progressive question kinds once their prerequisite **Lessons** are complete.
_Avoid_: Exercise text, quote

**Warm-Up**:
An optional vocabulary pre-step before a **Lesson** that introduces new words and re-tests previously missed words whenever a non-Arabic locale or **Help Language** is active.
_Avoid_: Vocab quiz, pretest

## Grammar & Visualisation

**I'rab Analysis**:
The grammatical reading of an Arabic word's written i'rab: its own inflectional state, sign, built-on form, attached pronouns, stem boundary, and harakat fading rules.
_Avoid_: Case parser, grammar regex

**Signed Word**:
An Arabic word rendered with its i'rab sign coloured by grammatical state — solid for a visible vowel or letter sign, hollow for a built word or pronoun holding a place, or a ring for a dropped or implied sign.
_Avoid_: Highlighted word, glyph overlay

## Practice & Progress

**Lesson Study**:
A learner's step-by-step progression through a **Lesson** — opening goal, optional **Warm-Up**, explanation cards, **Examples**, **Matn**, and summary — before taking its quiz.
_Avoid_: Lesson screen state, walkthrough wizard

**Practice Session**:
A single run through a queue of questions — whether a **Lesson** quiz, spaced review, **Drill Passage** drill, free drill, **Example** practice, or **Warm-Up** — where missed items return at the end until answered right.
_Avoid_: Quiz run, test session

**Question Attempt**:
The learner's live interaction with one question inside a **Practice Session**, holding stable choice/bank ordering, partial placements or cursor position, and grading across mid-question **Help Language** switches.
_Avoid_: Answer form, question widget state

**Learner Progress**:
A learner's persisted history across **Lessons**, spaced-repetition question boxes, **Mastery**, known **Warm-Up** words, and seen interface hints.
_Avoid_: User profile, save data

**Mastery**:
A 0–1 measure of how well a learner knows a **Lesson**, combining its authored questions and the **Drill Passage** words that depend on it.
_Avoid_: Score, completion percentage

## Language & Display

**Display Context**:
The learner's active presentation state: chosen locale, optional temporary **Help Language**, genitive terminology (`الجر` vs `الخفض`), harakat fading mode, theme, and text size.
_Avoid_: UI config, locale store

**Title**:
The name of a screen, unit, **Lesson**, explanation card, lesson part, drill collection, or drill mode: Arabic first in every language, with a smaller muted translation (its gloss) below it when the shown language is not Arabic.
_Avoid_: Heading (a question prompt is a heading, but not a title), label

**Help Language**:
A secondary non-Arabic language available to an Arabic-locale learner for one-tap page translation that resets automatically to Arabic on the next step, question, or screen.
_Avoid_: Fallback locale, secondary UI
