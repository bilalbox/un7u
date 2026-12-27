# Spike: Canonical Term Glossary (`glossary.json`) and Bilingual Drill Passage Term Scaffolding

- **Plan**: 008
- **Baseline commit**: `2578ae8`
- **Status**: Design & empirical audit (no `src/` or `tests/` changes)

---

## Executive Summary

1. **Glossary duplication & parity**: All 51 lessons duplicate a `glossary` map across `en.json` and `id.json` (**993** entries per language, **36,313 B** in `en` [9.1% of 397,870 B] and **38,726 B** in `id` [9.2% of 419,860 B]), collapsing to **220 unique Arabic term keys**. Key parity between `en.json` and `id.json` is **100% exact** (**0** mismatches across all 51 lessons); `ar.json` carries **0** glossary entries.
2. **Divergence audit**: **28** unique Arabic keys have >1 distinct definition in `en.json` and **29** in `id.json` (`نعت` diverges only in `id`; `فعل مضارع` has 3 variants in `en` vs 2 in `id`). Roughly half represent intentional **pedagogical progression** from Unit 1 (`01-fil-fail`..`04-filiyya-ismiyya`) to Unit 2+, while the other half—most notably **11** terms in `36-hal` (`hal`)—are **accidental drift**.
3. **Word-guide vs extra terms**: All **923** lesson example words have `word.guide` (**347** 1-tuples, **576** 4-tuples). Across the 993 lesson-glossary entries, **756** (109 unique terms) appear in `word.guide`, while **237** (across all 51 lessons, 130 unique terms—**111** *only ever* extra) do not; **216** of those 237 appear in the lesson's prose/summary/questions (`Lesson.svelte`'s `lessonTerms` `<details>` drawer), and **21** appear only inside `glossary`.
4. **Drill Passage coverage**: Across **262** passages (**1,248** words; **895** askable with `DrillWord.role`):
   - `analyze(word).state` (**4/4** unique values) maps **100% verbatim** to existing glossary keys (`مرفوع`, `منصوب`, `مخفوض`, `مجزوم`), and `clause.placeWord` (`رفع`, `نصب`, `خفض`) maps **100% verbatim**.
   - `DrillWord.role` (**28** unique values) has **17** verbatim matches (529 askable words) and **11** missing values (366 askable words): the English code sentinel `"verb"` (104 words—whose `irab` begins with `فعل ماضٍ` [77] or `فعل أمر` [27], both already in the glossary) plus **10** Arabic role phrases (262 words, 7 of which have shorter base entries already in the glossary).
   - `analyze(word).sign` (**15** unique values) has **3** verbatim matches, **11** deterministic normalizations (strip leading `ال` and trailing ` الظاهرة`), and **1** genuinely missing entry (`الكسرة المقدرة` / `كسرة مقدرة`, 9 words).
   - `analyze(word).builtOn` (**6** unique values) has **2** verbatim matches, **1** `ال`-strip match (`السكون` → `سكون`), and **3** un-ta-marbuta forms (`الفتح`, `الضم`, `الفتح المقدر`), plus an `irab.ts` `BUILT_ON` regex gap for `الكسر` on `q7-19` (`هَذِهِ`) and `m45` (`إِيَّاكِ`).
5. **Recommended architecture**: Extract one keyed `src/content/glossary.json` (`Record<string, { en: string; id: string }>`) preserving Kufan `خفض` keys, move per-lesson term lists to `core.json` (`terms: string[]`), and upgrade `Example.svelte` to scaffold Drill Passages from `DrillWord.role` + `analyze(word)` whenever `shownLocale() !== 'ar'` in a safe 2-PR rollout.

---

## 1. Lesson Glossary Inventory & Divergence Audit

### 1.1 Corpus Totals & Key Parity

| Metric | `en` | `id` | `ar` |
| --- | ---: | ---: | ---: |
| Lessons | 51 | 51 | 51 |
| Lessons with `glossary` | 51 | 51 | 0 |
| Total `glossary` entries | 993 | 993 | 0 |
| Unique Arabic keys | 220 | 220 | 0 |
| Key parity mismatches (`en` vs `id`) | 0 | 0 | — |
| Total JSON bytes (`src/content/lessons/*`) | 397,870 B | 419,860 B | — |
| Glossary JSON bytes | 36,313 B (9.1%) | 38,726 B (9.2%) | 0 B |

Every single one of the 51 lessons has identical `Object.keys(glossary)` in `en.json` and `id.json`. Because key sets are identical, frequency distributions are identical across `en` and `id`.

### 1.2 Term Frequency Distribution (across 51 lessons)

| Lesson frequency bucket | Unique terms | Share of 220 |
| --- | ---: | ---: |
| 1 lesson | 122 | 55.5% |
| 2–5 lessons | 68 | 30.9% |
| 6–10 lessons | 12 | 5.5% |
| 11–20 lessons | 5 | 2.3% |
| 21+ lessons | 13 | 5.9% |

Exact histogram (`lessons: term count`): `1: 122`, `2: 33`, `3: 15`, `4: 12`, `5: 8`, `6: 5`, `7: 1`, `9: 2`, `10: 4`, `12: 1`, `15: 1`, `16: 2`, `17: 1`, `23: 1`, `25: 1`, `28: 1`, `32: 1`, `34: 1`, `37: 1`, `39: 1`, `44: 1`, `45: 1`, `47: 2`, `50: 2`.

Top 20 most-duplicated keys: `مرفوع` (50), `ضمة` (50), `فتحة` (47), `منصوب` (47), `فاعل` (45), `فعل ماضٍ` (44), `مفعول به` (39), `كسرة` (37), `مخفوض` (34), `فعل مضارع` (32), `مبتدأ` (28), `اسم مخفوض` (25), `حرف خفض` (23), `خبر المبتدأ` (17), `مضاف إليه` (16), `واو` (16), `ياء` (15), `ألف` (12), `فعل أمر` (10), `سكون` (10).

### 1.3 `word.guide` vs Extra Lesson-Only Terms Audit

- **Example words**: **923** words across all 51 lessons; **923/923** (100%) define `word.guide` (**347** `[role]` 1-tuples; **576** `[role, status, marker, ending]` 4-tuples).
- **Coverage check**: **0** `word.guide` role/status/marker entries are missing from any lesson's `glossary`.
- **Entry breakdown (out of 993 per language)**:
  - **756** entries (**109** unique terms) are referenced by `word.guide` in that lesson.
  - **237** entries (spanning **all 51** lessons, **130** unique terms) are **extra** to `word.guide` in that lesson.
  - Of those 130 unique extra terms, **19** appear in `word.guide` in at least one other lesson, while **111** are **only ever extra** (never used in `word.guide` anywhere).
  - Of the 237 extra entries, **216** appear elsewhere in that lesson's JSON (`cards`, `summary`, `matn`, `questions`, `why`), serving the `lessonTerms` `<details>` drawer in `src/screens/Lesson.svelte:132-142`; **21** appear only inside `glossary` itself (e.g., `fil-fail`: `فعل أمر`, `فتحة`, `سكون`; `mubtada-khabar`: `مفعول به`, `فتحة`; `filiyya-ismiyya`: `مذكر`, `مؤنث`; `nasb-niyaba`: `ناصب`; `jazm`: `جازم`, `حرف علة`).

> [!IMPORTANT]
> Because `Lesson.svelte` renders `ui.lessonTerms` from `Object.entries(content.glossary)` for all 51 lessons—including the 111 conceptual terms (`كلام`, `لفظ`, `معرب`, `مبني`, `إعراب`, `بناء`, `عامل`, `تعذر`, `ثقل`, `شبه جملة`, `ناسخ`, `لا محل لها`, etc.) that never appear in `word.guide`—migrating to `glossary.json` must preserve a per-lesson `terms: string[]` list (in `core.json`) so each lesson's `Grammar terms` drawer stays scoped to that lesson.

### 1.4 Complete Divergence Inventory & Resolution Table (`en` = 28 terms, `id` = 29 terms)

Two clear sources of divergence emerge across the 51 lessons:
- **Pedagogical progression**: Early Unit 1 lessons (`01-fil-fail`, `02-fail-maful`, `03-mubtada-khabar`, `04-filiyya-ismiyya`, all marked `early: true`) explain vowels with concrete letter examples (`بُ (bu): short u above the letter`), explain cases by syntactic role before `إعراب` is introduced (`the case of the doer, marked here by ضمة`), and give fuller glosses (`doer: who or what performs the action`). Unit 2+ (`05-kalam` onward) converge on compact technical definitions (`u vowel (ـُ)`, `in the state of رفع`, `doer`).
- **Accidental drift**: `36-hal` (`hal`) diverges from the Unit 2+ standard on **11** terms (`12` in `id` including `نعت`) using standalone phrasing (`in the nominative or indicative form`, `berstatus rafak`, `short u (بُ)`, `wāw in the plural ending ـُونَ`). Three smaller divergences occur in `jawazim` (`حرف نفي وجزم` narrowed for `لَمَّا` vs `لَمْ`), `zanna` vs `jumal-la-mahall` (`مفعول به ثان`), and `filiyya-ismiyya` (`مضارع`).

| # | Term | Class | Variants (`en` / `id` counts & lessons) | Recommended Canonical Definition (`en` / `id`) |
| --- | --- | --- | --- | --- |
| 1 | `مرفوع` | **Pedagogical** (Unit 1) + **Drift** (`hal`) | **en (4)**: `"the case of the doer, marked here by ضمة"` (2: `fil-fail`, `fail-maful`); `"case marked here by ـُ or ـٌ"` (2: `mubtada-khabar`, `filiyya-ismiyya`); `"in the state of رفع"` (45); `"in the nominative or indicative form"` (1: `hal`)<br>**id (4)**: `"status pelaku, di sini ditandai dengan ضمة"` (2); `"status yang di sini ditandai dengan ـُ atau ـٌ"` (2); `"berstatus رفع"` (45); `"berstatus rafak"` (1: `hal`) | **en**: `"in the state of رفع"`<br>**id**: `"berstatus رفع"` |
| 2 | `منصوب` | **Pedagogical** (Unit 1) + **Drift** (`hal`) | **en (4)**: `"the case of the direct object, marked here by فتحة"` (1: `fail-maful`); `"case marked here by ـَ or ـً"` (2: `mubtada-khabar`, `filiyya-ismiyya`); `"in the state of نصب"` (43); `"in the accusative case"` (1: `hal`)<br>**id (4)**: `"status objek, di sini ditandai dengan فتحة"` (1); `"status yang di sini ditandai dengan ـَ atau ـً"` (2); `"berstatus نصب"` (43); `"berstatus nasab"` (1: `hal`) | **en**: `"in the state of نصب"`<br>**id**: `"berstatus نصب"` |
| 3 | `اسم` | **Pedagogical** | **en (3)**: `"noun: names a person, thing or idea"` (2: `fil-fail`, `fail-maful`); `"noun or adjective here"` (2: `mubtada-khabar`, `filiyya-ismiyya`); `"noun, name, pronoun or adjective"` (2: `aqsam`, `alamat-ism`)<br>**id (3)**: `"kata benda: menyebut orang, benda, atau gagasan"` (2); `"kata benda atau kata sifat di sini"` (2); `"kata benda, nama, kata ganti, atau kata sifat"` (2) | **en**: `"noun, name, pronoun or adjective"`<br>**id**: `"kata benda, nama, kata ganti, atau kata sifat"` |
| 4 | `ضمة` | **Pedagogical** (Unit 1) + **Drift** (`hal`) | **en (3)**: `"بُ (bu): short u above the letter"` (2: `fil-fail`, `fail-maful`); `"u vowel (ـُ)"` (47); `"short u (بُ)"` (1: `hal`)<br>**id (3)**: `"بُ (bu): bunyi u pendek di atas huruf"` (2); `"harakat u (ـُ)"` (47); `"bunyi u pendek (بُ)"` (1: `hal`) | **en**: `"u vowel (ـُ)"`<br>**id**: `"harakat u (ـُ)"` |
| 5 | `فتحة` | **Pedagogical** (Unit 1) + **Drift** (`hal`) | **en (3)**: `"بَ (ba): short a above the letter"` (2: `fil-fail`, `fail-maful`); `"a vowel (ـَ)"` (44); `"short a (بَ)"` (1: `hal`)<br>**id (3)**: `"بَ (ba): bunyi a pendek di atas huruf"` (2); `"harakat a (ـَ)"` (44); `"bunyi a pendek (بَ)"` (1: `hal`) | **en**: `"a vowel (ـَ)"`<br>**id**: `"harakat a (ـَ)"` |
| 6 | `كسرة` | **Pedagogical** (Unit 1) + **Drift** (`hal`) | **en (3)**: `"بِ (bi): short i below the letter"` (2: `fil-fail`, `fail-maful`); `"i vowel (ـِ)"` (34); `"short i (بِ)"` (1: `hal`)<br>**id (3)**: `"بِ (bi): bunyi i pendek di bawah huruf"` (2); `"harakat i (ـِ)"` (34); `"bunyi i pendek (بِ)"` (1: `hal`) | **en**: `"i vowel (ـِ)"`<br>**id**: `"harakat i (ـِ)"` |
| 7 | `فاعل` | **Pedagogical** (Unit 1) | **en (3)**: `"doer: who or what performs the action"` (2: `fil-fail`, `fail-maful`); `"doer of the action"` (2: `mubtada-khabar`, `filiyya-ismiyya`); `"doer"` (41)<br>**id (3)**: `"pelaku: siapa atau apa yang melakukan tindakan"` (2); `"pelaku tindakan"` (2); `"pelaku"` (41) | **en**: `"doer"` (or `"doer of the action"`)<br>**id**: `"pelaku"` |
| 8 | `مفعول به` | **Pedagogical** (Unit 1) | **en (3)**: `"direct object: the person or thing the action affects"` (1: `fail-maful`); `"who or what the action affects"` (2: `mubtada-khabar`, `filiyya-ismiyya`); `"direct object"` (36)<br>**id (3)**: `"objek: orang atau benda yang dikenai tindakan"` (1); `"orang atau benda yang dikenai tindakan"` (2); `"objek langsung"` (36) | **en**: `"direct object"`<br>**id**: `"objek langsung"` |
| 9 | `فعل مضارع` | **Pedagogical** (Unit 1) + **Drift** (`filiyya-ismiyya` in `en`) | **en (3)**: `"verb for a present or future action"` (2: `fil-fail`, `fail-maful`); `"verb for present or future"` (1: `filiyya-ismiyya`); `"verb for the present or future"` (29)<br>**id (2)**: `"kata kerja untuk tindakan sekarang atau nanti"` (2: `fil-fail`, `fail-maful`); `"kata kerja untuk masa kini atau masa depan"` (30) | **en**: `"verb for the present or future"`<br>**id**: `"kata kerja untuk masa kini atau masa depan"` |
| 10 | `فعل ماضٍ` | **Pedagogical** (Unit 1) | **en (2)**: `"past verb: an action that already happened"` (2: `fil-fail`, `fail-maful`); `"past-tense verb"` (42)<br>**id (2)**: `"kata kerja untuk tindakan yang sudah terjadi"` (2); `"kata kerja lampau"` (42) | **en**: `"past-tense verb"`<br>**id**: `"kata kerja lampau"` |
| 11 | `فعل أمر` | **Pedagogical** (Unit 1) | **en (2)**: `"command: tells someone to do something"` (1: `fil-fail`); `"command, such as “write!”"` (9)<br>**id (2)**: `"kata perintah: meminta seseorang melakukan sesuatu"` (1); `"kata perintah, seperti “tulislah!”"` (9) | **en**: `"command, such as “write!”"`<br>**id**: `"kata perintah, seperti “tulislah!”"` |
| 12 | `فعل` | **Pedagogical** (Unit 1) | **en (2)**: `"verb: tells what happens"` (2: `fil-fail`, `fail-maful`); `"verb"` (4: `mubtada-khabar`, `filiyya-ismiyya`, `aqsam`, `alamat-fil`)<br>**id (2)**: `"kata kerja: menunjukkan apa yang terjadi"` (2); `"kata kerja"` (4) | **en**: `"verb"`<br>**id**: `"kata kerja"` |
| 13 | `سكون` | **Pedagogical** (Unit 1) | **en (2)**: `"بْ (b): no vowel after the consonant"` (2: `fil-fail`, `fail-maful`); `"no vowel (ـْ)"` (8)<br>**id (2)**: `"بْ (b): tanpa vokal setelah konsonan"` (2); `"tanpa harakat (ـْ)"` (8) | **en**: `"no vowel (ـْ)"`<br>**id**: `"tanpa harakat (ـْ)"` |
| 14 | `مخفوض` | **Pedagogical** (Unit 1) | **en (2)**: `"the case after a preposition, marked here by كسرة"` (1: `fil-fail`); `"in the state of خفض"` (33)<br>**id (2)**: `"status setelah kata depan, di sini ditandai dengan كسرة"` (1); `"berstatus خفض"` (33) | **en**: `"in the state of خفض"`<br>**id**: `"berstatus خفض"` |
| 15 | `حرف خفض` | **Pedagogical** (Unit 1) | **en (2)**: `"preposition, like مِنَ (from)"` (1: `fil-fail`); `"preposition, such as “to” or “in”"` (22)<br>**id (2)**: `"kata depan, seperti مِنَ (dari)"` (1); `"kata depan, seperti “ke” atau “di”"` (22) | **en**: `"preposition, such as “to” or “in”"`<br>**id**: `"kata depan, seperti “ke” atau “di”"` |
| 16 | `حرف عطف` | **Pedagogical** (Unit 1) | **en (2)**: `"a linking word, like وَ (and)"` (1: `fail-maful`); `"joining word, such as “and”"` (4)<br>**id (2)**: `"kata penghubung, seperti وَ (dan)"` (1); `"kata sambung, seperti “dan”"` (4) | **en**: `"joining word, such as “and”"`<br>**id**: `"kata sambung, seperti “dan”"` |
| 17 | `جملة` | **Pedagogical** (Unit 1 vs Unit 9) | **en (2)**: `"sentence"` (1: `filiyya-ismiyya`); `"a verb with its doer, or a مبتدأ with its خبر"` (1: `jumla`)<br>**id (2)**: `"kalimat"` (1); `"kata kerja dengan pelakunya, atau مبتدأ dengan خبر"` (1) | **en**: `"a verb with its doer, or a مبتدأ with its خبر"`<br>**id**: `"kata kerja dengan pelakunya, atau مبتدأ dengan خبر"` |
| 18 | `جملة اسمية` | **Pedagogical** (Unit 1 vs Unit 5/9) | **en (2)**: `"nominal sentence: topic first here"` (1: `filiyya-ismiyya`); `"sentence that begins with a noun"` (2: `mubtada`, `jumla`)<br>**id (2)**: `"kalimat nominal: di sini diawali pokok pembicaraan"` (1); `"kalimat yang diawali kata benda"` (2) | **en**: `"sentence that begins with a noun"`<br>**id**: `"kalimat yang diawali kata benda"` |
| 19 | `جملة فعلية` | **Pedagogical** (Unit 1 vs Unit 5/9) | **en (2)**: `"verbal sentence: verb first"` (1: `filiyya-ismiyya`); `"sentence that begins with a verb"` (2: `mubtada`, `jumla`)<br>**id (2)**: `"kalimat verbal: diawali kata kerja"` (1); `"kalimat yang diawali kata kerja"` (2) | **en**: `"sentence that begins with a verb"`<br>**id**: `"kalimat yang diawali kata kerja"` |
| 20 | `مضارع` | **Accidental drift** | **en (2)**: `"present or future verb form"` (1: `filiyya-ismiyya`); `"the form for the present or future"` (5)<br>**id (2)**: `"bentuk kata kerja masa kini atau masa depan"` (1); `"bentuk untuk masa kini atau masa depan"` (5) | **en**: `"the form for the present or future"`<br>**id**: `"bentuk untuk masa kini atau masa depan"` |
| 21 | `ألف` | **Accidental drift** (`hal`) | **en (2)**: `"the letter ا as a sign"` (11); `"alif in the dual ending ـَانِ"` (1: `hal`)<br>**id (2)**: `"huruf ا sebagai tanda"` (11); `"alif pada akhiran bentuk dua ـَانِ"` (1: `hal`) | **en**: `"the letter ا as a sign"`<br>**id**: `"huruf ا sebagai tanda"` |
| 22 | `واو` | **Accidental drift** (`hal`) | **en (2)**: `"the letter و as a sign"` (15); `"wāw in the plural ending ـُونَ"` (1: `hal`)<br>**id (2)**: `"huruf و sebagai tanda"` (15); `"wau pada akhiran jamak ـُونَ"` (1: `hal`) | **en**: `"the letter و as a sign"`<br>**id**: `"huruf و sebagai tanda"` |
| 23 | `ياء` | **Accidental drift** (`hal`) | **en (2)**: `"the letter ي as a sign"` (14); `"yāʾ in the dual ـَيْنِ or plural ـِينَ"` (1: `hal`)<br>**id (2)**: `"huruf ي sebagai tanda"` (14); `"ya pada akhiran bentuk dua ـَيْنِ atau jamak ـِينَ"` (1: `hal`) | **en**: `"the letter ي as a sign"`<br>**id**: `"huruf ي sebagai tanda"` |
| 24 | `جمع مؤنث سالم` | **Accidental drift** (`hal`) | **en (2)**: `"regular feminine plural: ـَات"` (4); `"regular feminine plural"` (1: `hal`)<br>**id (2)**: `"jamak feminin beraturan: ـَات"` (4); `"jamak feminin beraturan"` (1: `hal`) | **en**: `"regular feminine plural: ـَات"`<br>**id**: `"jamak feminin beraturan: ـَات"` |
| 25 | `جمع مذكر سالم` | **Accidental drift** (`hal`) | **en (2)**: `"regular masculine plural: ـُونَ"` (4); `"regular masculine plural"` (1: `hal`)<br>**id (2)**: `"jamak maskulin beraturan: ـُونَ"` (4); `"jamak maskulin beraturan"` (1: `hal`) | **en**: `"regular masculine plural: ـُونَ"`<br>**id**: `"jamak maskulin beraturan: ـُونَ"` |
| 26 | `حال` | **Accidental drift** (`hal`) | **en (2)**: `"state at the time of an action"` (1: `hal`); `"how someone was at the time of the action"` (4)<br>**id (2)**: `"keterangan keadaan saat tindakan terjadi"` (1: `hal`); `"keadaan seseorang saat perbuatan terjadi"` (4) | **en**: `"how someone was at the time of the action"`<br>**id**: `"keadaan seseorang saat perbuatan terjadi"` |
| 27 | `حرف نفي وجزم` | **Accidental drift** (example-specific) | **en (2)**: `"“did not” (past negation), and it gives جزم"` (5: `aqsam`, `anwa-irab`, `jazm`, `murabat`, `atf`); `"“not (yet)”, and it gives جزم"` (1: `jawazim`)<br>**id (2)**: `"“tidak” (untuk lampau), dan menyebabkan جزم"` (5); `"“(belum) tidak”, dan menyebabkan جزم"` (1) | **en**: `"particle of negation that gives جزم (such as لَمْ, لَمَّا)"`<br>**id**: `"partikel penyangkalan yang menyebabkan جزم (seperti لَمْ, لَمَّا)"` |
| 28 | `مفعول به ثان` | **Accidental drift** | **en (2)**: `"the second object: what is said about the first"` (1: `zanna`); `"the second object of a verb that takes two"` (1: `jumal-la-mahall`)<br>**id (2)**: `"objek kedua: keterangan tentang objek pertama"` (1); `"objek kedua pada kata kerja yang membutuhkan dua objek"` (1) | **en**: `"the second object of a verb that takes two"`<br>**id**: `"objek kedua pada kata kerja yang membutuhkan dua objek"` |
| 29 (`id` only) | `نعت` | **Accidental drift** (`hal` in `id`) | **en (1)**: `"adjective describing a noun"` (10)<br>**id (2)**: `"kata sifat yang menerangkan kata benda"` (9); `"kata sifat yang menerangkan nomina"` (1: `hal`) | **en**: `"adjective describing a noun"`<br>**id**: `"kata sifat yang menerangkan kata benda"` |

---

## 2. Drill Passage Term Coverage Audit

Corpus (`src/content/drills/{quran,hadith,hikam}.json`):
- `quran`: 154 passages, 723 words, 490 askable
- `hadith`: 56 passages, 298 words, 222 askable
- `hikam`: 52 passages, 227 words, 183 askable
- **Total**: **262** passages, **1,248** words (**895** askable with `DrillWord.role`, **353** non-askable without `role`).

### 2.1 `DrillWord.role` Coverage (895 askable words, 28 unique roles)

- **17 roles (529 words) already exist verbatim** in the 220-key glossary:
  `مفعول به` (100), `مضاف إليه` (83), `مبتدأ` (65), `فاعل` (43), `خبر المبتدأ` (38), `معطوف` (25), `نعت` (23), `مفعول مطلق` (22), `منادى` (21), `ظرف` (19), `توكيد` (17), `حال` (16), `مستثنى` (15), `مفعول لأجله` (14), `بدل` (13), `نائب فاعل` (9), `تمييز` (6).
- **11 roles (366 words) are missing verbatim** from the 220-key glossary:

| Missing `DrillWord.role` | Words | Base / Related Entry in 220-Key Glossary? | Notes |
| --- | ---: | --- | --- |
| `verb` | 104 | `فعل ماضٍ` (77), `فعل أمر` (27) | Code sentinel (`types.ts:59`), not Arabic. `irab` prefix (`فعل ماضٍ` vs `فعل أمر`) resolves it cleanly at runtime without adding an English key. |
| `اسم مخفوض بحرف` | 92 | `اسم مخفوض` (25 lessons) | Direct prepositional specialization of `اسم مخفوض`. |
| `فعل مضارع مرفوع` | 53 | `فعل مضارع` + `مرفوع` | Compound role; not a single key in the 220. |
| `اسم «لا» النافية للجنس` | 26 | `اسم «لا»` (`39-la`) | Longer phrasing of `اسم «لا»`. |
| `فعل مضارع منصوب` | 24 | `فعل مضارع` + `منصوب` | Compound role; not a single key in the 220. |
| `فعل مضارع مجزوم` | 22 | `فعل مضارع` + `مجزوم` | Compound role; not a single key in the 220. |
| `اسم «إنّ» أو إحدى أخواتها` | 17 | `اسم «إنّ»` (`27-inna`) | Generalization across `إنّ` and sisters. |
| `خبر «إنّ» أو إحدى أخواتها` | 10 | `خبر «إنّ»` (`27-inna`) | Generalization across `إنّ` and sisters. |
| `اسم «كان» أو إحدى أخواتها` | 9 | `اسم «كان»` (`26-kana`) | Generalization across `كان` and sisters. |
| `خبر «كان» أو إحدى أخواتها` | 8 | `خبر «كان»` (`26-kana`) | Generalization across `كان` and sisters. |
| `خبر «لا» النافية للجنس` | 1 | `خبر «لا»` (`39-la`) | Longer phrasing of `خبر «لا»`. |

### 2.2 `analyze(word).state` / `sign` / `builtOn` Coverage (all 1,248 words & 895 askable words)

Running `analyze(word)` from `src/lib/irab.ts` across all 1,248 drill words:

1. **States (`analyze(word).state`)**:
   - **892** of 1,248 words have a non-null `state` (**808** of 895 askable; **84** of 353 non-askable). The **87** askable words with `state === null` are all `role: "verb"` built past/imperative verbs (every askable word has at least `state` or `builtOn`—**0** have neither).
   - **4/4 (100%) map directly** to existing glossary keys:
     - `nasb` → `منصوب` (346 all / 325 askable)
     - `khafd` → `مخفوض` (258 all / 202 askable)
     - `raf` → `مرفوع` (248 all / 242 askable)
     - `jazm` → `مجزوم` (40 all / 39 askable)
   - Additionally, `analyze(word).clause?.kind === 'place'` exposes `placeWord` (`نصب` 47, `رفع` 18, `خفض` 6—all 71 on askable words), and **3/3** (`رفع`, `نصب`, `خفض`) already exist verbatim in the 220-key glossary.

2. **Signs (`analyze(word).sign`)**:
   - **724** of 1,248 words have an explicit `sign` (**721** of 895 askable; **3** of 353 non-askable). All **15** unique `sign` phrases appear on askable words:

| `analyze(word).sign` | All | Askable | Verbatim in 220? | Normalized Glossary Key | Status |
| --- | ---: | ---: | --- | --- | --- |
| `الفتحة الظاهرة` | 238 | 237 | No | `فتحة` | Maps via strip `ال` + ` الظاهرة` |
| `الضمة الظاهرة` | 189 | 188 | No | `ضمة` | Maps via strip `ال` + ` الظاهرة` |
| `الكسرة الظاهرة` | 167 | 167 | No | `كسرة` | Maps via strip `ال` + ` الظاهرة` |
| `الياء` | 28 | 28 | No | `ياء` | Maps via strip `ال` |
| `الضمة المقدرة` | 15 | 15 | No | `ضمة مقدرة` | Maps via strip `ال` (`ضمة مقدرة` exists) |
| `السكون` | 13 | 13 | No | `سكون` | Maps via strip `ال` |
| `حذف النون` | 12 | 12 | **Yes** | `حذف النون` | Verbatim match |
| `الألف` | 12 | 11 | No | `ألف` | Maps via strip `ال` |
| `الفتحة المقدرة` | 11 | 11 | No | `فتحة مقدرة` | Maps via strip `ال` (`فتحة مقدرة` exists) |
| `ثبوت النون` | 9 | 9 | **Yes** | `ثبوت النون` | Verbatim match |
| `الفتحة` | 9 | 9 | No | `فتحة` | Maps via strip `ال` |
| `الواو` | 9 | 9 | No | `واو` | Maps via strip `ال` |
| `الكسرة المقدرة` | 9 | 9 | No | `كسرة مقدرة` | **MISSING** (`كسرة مقدرة` not in 220) |
| `حذف حرف العلة` | 2 | 2 | **Yes** | `حذف حرف العلة` | Verbatim match |
| `الكسرة` | 1 | 1 | No | `كسرة` | Maps via strip `ال` |

3. **Built-on forms (`analyze(word).builtOn`)**:
   - **238** of 1,248 words have `builtOn` (**171** of 895 askable; **67** of 353 non-askable), with **6** unique values (84 askable words have *both* `state` and `builtOn`, e.g., `إِيَّاكَ`, `رَيْبَ`, `آدَمُ`, `هَذَا`):

| `analyze(word).builtOn` | All | Askable | Verbatim in 220? | Candidate Glossary Key | Status |
| --- | ---: | ---: | --- | --- | --- |
| `الفتح` | 110 | 81 | No | `فتح` (or alias → `فتحة`) | **MISSING** (`فتحة` exists, `فتح` does not) |
| `السكون` | 72 | 49 | No | `سكون` | Maps via strip `ال` |
| `الضم` | 22 | 16 | No | `ضم` (or alias → `ضمة`) | **MISSING** (`ضمة` exists, `ضم` does not) |
| `حذف النون` | 17 | 10 | **Yes** | `حذف النون` | Verbatim match |
| `الفتح المقدر` | 11 | 9 | No | `فتح مقدر` (or alias → `فتحة مقدرة`) | **MISSING** (`فتحة مقدرة` exists, `فتح مقدر` does not) |
| `حذف حرف العلة` | 6 | 6 | **Yes** | `حذف حرف العلة` | Verbatim match |

- **Edge case discovered in `src/lib/irab.ts`**: Three askable drill words have `state !== null`, `sign === null`, and `builtOn === null`:
  1. `q7-19` `هَذِهِ`: `"اسم إشارة مبني على الكسر في محل نصب مفعول به"` — `BUILT_ON` regex (`src/lib/irab.ts:104`) lists `الفتح المقدر|الفتح|السكون|الضم|حذف حرف العلة|حذف النون` and omits `الكسر`.
  2. `m45` `إِيَّاكِ`: `"ضمير منفصل مبني على الكسر في محل نصب مفعول به مقدم"` — same `الكسر` omission.
  3. `q20-17` `تِلْكَ`: `"اسم إشارة مبني في محل رفع خبر"` — `irab` omits the `على ...` vowel, so `builtOn` is legitimately `null` (and `clause` is `null` because `parseClause` requires `مبني على `).

### 2.3 Exact Additional Glossary Entries Needed for 100% Askable Drill Coverage

Depending on whether drill roles/built-on forms use **direct keys** or **aliasing/normalization**:

- **Option A — Direct keys (zero aliasing on Arabic roles/builtOn, runtime map for `"verb"`)**: **14 entries** (15 if `BUILT_ON` adds `الكسر` → `كسر`):
  - **10 roles**: `اسم مخفوض بحرف`, `فعل مضارع مرفوع`, `فعل مضارع منصوب`, `فعل مضارع مجزوم`, `اسم «كان» أو إحدى أخواتها`, `خبر «كان» أو إحدى أخواتها`, `اسم «إنّ» أو إحدى أخواتها`, `خبر «إنّ» أو إحدى أخواتها`, `اسم «لا» النافية للجنس`, `خبر «لا» النافية للجنس`
  - **1 sign**: `كسرة مقدرة`
  - **3 builtOn**: `فتح`, `ضم`, `فتح مقدر` (plus `كسر` if `BUILT_ON` regex in `irab.ts` is extended)
- **Option B — Minimal keys (alias the 7 sister/prepositional roles + normalize `builtOn` vowel forms to `فتحة`/`ضمة`/`فتحة مقدرة`/`كسرة`)**: **4 entries**:
  - `كسرة مقدرة` (sign)
  - `فعل مضارع مرفوع`, `فعل مضارع منصوب`, `فعل مضارع مجزوم` (or **1 entry** if compound `فعل مضارع <state>` roles decompose into `فعل مضارع` + `<state>` at lookup time).

In both options, `"verb"` (`104` words) is resolved from `word.irab` (`/^فعل أمر/.test(word.irab) ? 'فعل أمر' : 'فعل ماضٍ'`) rather than polluting an Arabic-keyed glossary with an English key.

---

## 3. Proposed `src/content/glossary.json` Schema & Conventions

### 3.1 Keyed Object vs Array Comparison

| Dimension | Keyed Object (`Record<string, { en: string; id: string }>`) | Array (`Array<{ term: string; en: string; id: string }>`) |
| --- | --- | --- |
| Lookup cost | O(1) direct property access (`glossary[key]`) | Requires building a `Map` on module load |
| Uniqueness | JSON parser / linter / TS checks naturally prevent duplicate keys | Duplicate `term` objects silently parse and require test assertions |
| Diff hygiene | Single-line or 4-line per-key diff; adding/editing a term touches 1 block | Reordering or inserting shifts array indices; noisier diffs |
| Authoring & tooling | Matches existing `glossary: Record<string, string>` and `VocabWord.meaning: Record<Exclude<Locale, 'ar'>, string>` | Needs extra schema wrapper or index lookup |
| Metadata extensibility | Can add optional fields later if needed (`{ en, id, aliases? }`) without breaking key uniqueness | Same, at the cost of linear search unless indexed |

**Recommendation**: **Keyed object** (`Record<string, GlossaryEntry>`) at `src/content/glossary.json`:

```json
{
  "فاعل": {
    "en": "doer",
    "id": "pelaku"
  },
  "مخفوض": {
    "en": "in the state of خفض",
    "id": "berstatus خفض"
  }
}
```

TypeScript contract in `src/content/types.ts`:

```ts
export type Glossary = Record<string, Record<Exclude<Locale, 'ar'>, string>>;
```

And per-lesson scope in `core.json` (on `Lesson`):

```ts
/** Arabic terms from `glossary.json` shown in this lesson's terms drawer. */
terms?: string[];
```

Why `terms: string[]` belongs in `core.json` (not duplicated in `en.json` and `id.json`): the list of Arabic grammar terms taught in a lesson is language-independent, just like `examples` and `questions`. Putting `terms` once in `core.json` eliminates all 51×2 glossary parity risks permanently.

### 3.2 Kufan `خفض` Convention & `term()` / `toJarr()` Runtime Behavior

- **Storage keys stay Kufan**: All keys in `src/content/glossary.json` (`خفض`, `مخفوض`, `حرف خفض`, `اسم مخفوض`, `اسم مخفوض بحرف`) and all `terms` entries in `core.json` keep the Kufan `خفض` spelling, matching `core.json` and `drills/*.json`.
- **Definitions stay Kufan**: Explanations such as `"in the state of خفض"` / `"berstatus خفض"` keep `خفض` verbatim.
- **Lookup before transformation**: Code MUST look up `glossary[rawKey]` **before** calling `term(...)` (never `glossary[term(key)]`), because `term()` converts `خفض` → `جر` when `settings.terms === 'jarr'`.
- **Display after lookup**:
  - Term label: `term(key)` (or `term(displayKey)`).
  - Definition text: `<Mixed text={def} />` — `src/components/Mixed.svelte:19` already runs `raw ? text : term(text)` on every rendered string, automatically converting `خفض` → `جر` inside `en` and `id` definitions when `settings.terms === 'jarr'`.
- **Search & tests**:
  - Any search over glossary keys/definitions must normalize both query and candidate with `normalize(toJarr(s))` (matching `src/lib/examples.ts:35`), so searching either `مخفوض` or `مجرور` finds the entry.
  - `tests/content.test.ts` (`can say جر for every خفض`, line 238) must include `glossary` JSON in its `toJarr` completeness assertion.

---

## 4. `Example.svelte` Drill Passage Scaffolding & Lookup Design

### 4.1 Current Gap in `Example.svelte`

In `src/components/Example.svelte`:
- `glossary` is an optional prop (`glossary?: Record<string, string>`), passed by `Lesson.svelte:110` and `Examples.svelte:101`, but **omitted** by Drill Passage call sites in `Examples.svelte:134` and `Quiz.svelte:155`.
- `glossLang` is also **omitted** by `Examples.svelte:134` and `Quiz.svelte:155`.
- `guide` (`Example.svelte:34`) reads only `word?.guide`, which exists on all 923 lesson `Word`s but on **0** of the 1,248 `DrillWord`s (`DrillWord` uses `role` + `irab`).
- Consequently, tapping a word in a Drill Passage renders `<p>{term(word.irab)}</p>` alone, even in English/Indonesian or Help Language mode.

### 4.2 Target `Example.svelte` Contract for Drill Passages

1. **Activation rule**: Scaffolding renders whenever `shownLocale() !== 'ar'`.
   - When `settings.locale === 'en' | 'id'`: `shownLocale()` is `'en'` or `'id'` → scaffolding is shown.
   - When `settings.locale === 'ar'` with `settings.help === 'none'` (Arabic-only): `shownLocale()` is `'ar'` → **untouched** (only Arabic `word.irab` is rendered).
   - When `settings.locale === 'ar'` with `settings.help !== 'none'` (Arabic + Help Language): `shownLocale()` is `'ar'` by default (untouched) and switches reactively to `'en' | 'id'` on Help Language toggle (`switchLocale()` / `Alt+L`), revealing the bilingual scaffolding immediately without reloading.
2. **Typed word union**: Accept `words: readonly (Word | DrillWord)[]` on `Example.svelte`'s `example` prop (`Pick<Example, 'source'> & { words: readonly (Word | DrillWord)[] } & Partial<Pick<Example, 'tree'>>`).
3. **Unified breakdown builder (`wordGuide(word, locale)`)**:
   - **Lesson `Word` (`word.guide`)**: Preserve existing 1-tuple (`role`) and 4-tuple (`role`, `status`, `marker`, `ending`) behavior, reading definitions from canonical `glossary` by `locale` (with optional per-lesson override if retained for Unit 1).
   - **Drill `DrillWord` (no `word.guide`)**: When `locale !== 'ar'`, compute structured fields from `word` + `analyze(word)`:
     - **Role (`ui.wordRole`)**: If `word.role` is set:
       - `'verb'` → resolve display key from `/^فعل أمر/.test(word.irab) ? 'فعل أمر' : 'فعل ماضٍ'`.
       - Otherwise → resolve `word.role` via canonical glossary lookup (direct key or alias table, e.g. `اسم مخفوض بحرف` → `اسم مخفوض`).
       - Render `<bdi lang="ar" dir="rtl">{term(roleDisplay)}</bdi> — <Mixed text={def} />`.
       - If `!word.role` (non-askable particle/connector like `لَا`, `يَا`, `إِنَّ`): omit `Role` (or optionally match `analyze(word)` if `state`/`builtOn` is non-null—84 non-askable words have `state`, 67 have `builtOn`; keeping scaffolding scoped to askable words or non-null `analyze` fields is clean and noise-free).
     - **Case / State (`ui.wordCase`)**: From `analyze(word)`:
       - If `analysis.state`: map `STATE_TERM[analysis.state]` (`مرفوع`, `منصوب`, `مخفوض`, `مجزوم`); if `analysis.clause?.kind === 'place'`, optionally clarify `في محل ${analysis.clause.placeWord}` alongside the glossary gloss for `في محل` / state.
     - **Marker / Built-on (`ui.wordMarker` or `ui.wordBuiltOn`)**:
       - If `analysis.sign`: normalize (`strip leading ال and trailing الظاهرة`) → look up glossary definition (`<bdi lang="ar" dir="rtl">{term(analysis.sign)}</bdi> — <Mixed text={signDef} />`).
       - Else if `analysis.builtOn`: show `مبني على ${analysis.builtOn}` with glossary gloss for the normalized `builtOn` term (and fix `BUILT_ON` regex for `الكسر` if desired).
   - **Language attribute**: `<dl lang={lang} dir="ltr">` uses `const lang = $derived(glossLang ?? shownLocale())` so `Examples.svelte:134` and `Quiz.svelte:155` get proper `lang="en"` / `lang="id"` even without explicitly passing `glossLang`.

### 4.3 Cross-Lesson Term Lookup: Inline in `#examples` vs Dedicated `#terms` Screen

| Criterion | Option 1: Inline in `#examples` | Option 2: Dedicated `#terms` route/screen |
| --- | --- | --- |
| Navigation footprint | Zero new Home cards or routes (`router.svelte.ts` unchanged) | Adds a 3rd discovery card on `Home.svelte` + `#terms` route + header |
| Search UX | Reuses existing search box (`searchExamples`) and `TERMS` chips; matching glossary entries appear as a collapsible/top `"Terms"` card above sentence results | Dedicated A–Z / unit-grouped reference list with instant filter across all 220+ terms |
| Learner workflow | Learner searches `"فاعل"` or `"doer"` once → sees both the definition *and* example sentences + `"Practise on these sentences"` | Learner browsing or reviewing terminology gets a clean reference without sentence clutter, with `"Find examples →"` deep-linking to `#examples?q=...` |
| Arabic-only mode (`shownLocale() === 'ar'`) | `Examples.svelte` already works in Arabic; term definitions can simply hide when `shownLocale() === 'ar'` | Would either hide the `#terms` entry point in Arabic-only mode or show Arabic term links to `#examples` without English/ID glosses |
| Implementation cost | Low (1 section inside `Examples.svelte`, ~40 LOC) | Medium (new `Terms.svelte` screen, `Route`, `Home.svelte` card, `ui` strings) |

**Comparison takeaway**: Inline in `#examples` is lowest-friction if learners primarily look up a term to see examples and practise; a dedicated `#terms` screen (linking to `#examples?q=<term>`) is much cleaner as a browsable 220-term reference dictionary when `shownLocale() !== 'ar'`.

---

## 5. Safe 2-PR Migration Plan

### PR 1: Canonical `glossary.json` Extraction (Zero UI Feature Drift)

**Goal**: Eliminate 51-way glossary duplication with zero regression to lesson rendering or tests.

1. **Write a one-off extraction script** (deleted before merge or kept under `scripts/` if maintained):
   - Read all 51 `src/content/lessons/*/{core,en,id}.json`.
   - For each lesson, write `core.json.terms = Object.keys(en.glossary)` (preserving exact order).
   - Build `src/content/glossary.json` using the resolved canonical definitions for the 220 terms (from §1.4).
   - Remove `"glossary"` from all 102 `en.json` and `id.json` files (unless Unit 1 overrides are kept—see Open Question 1).
2. **Update types & content loader**:
   - `src/content/types.ts`: add `Glossary` type, add `terms?: string[]` to `Lesson`, remove (or mark optional override) `glossary` on `Explanation`.
   - `src/content/index.ts`: export `glossary` (imported from `./glossary.json`) and helper `glossaryFor(termKeys, locale)` / `defineTerm(key, locale)`.
3. **Update consumers**:
   - `src/screens/Lesson.svelte`: render `ui.lessonTerms` from `lesson.terms` + `glossary` for `locale` (only when `locale !== 'ar'`), pass `glossary` (or let `Example.svelte` resolve from canonical `glossary` by `glossLang ?? shownLocale()`).
   - `src/screens/Examples.svelte`: pass `lesson.terms` / resolved glossary or rely on `Example.svelte`'s canonical lookup.
4. **Update `tests/content.test.ts`**:
   - Assert every `lesson.terms` entry exists in `glossary.json` for both `en` and `id`.
   - Assert every `word.guide` role/status/marker is in `lesson.terms` AND in `glossary.json`.
   - Extend `can say جر for every خفض` (`tests/content.test.ts:238`) to include `glossary.json` and `lesson.terms`.
   - Assert `en.json` / `id.json` no longer carry redundant `glossary` blocks (unless Unit 1 overrides are explicitly allowed).
5. **Verify**: `npm run check && npm test && npm run build`.

### PR 2: Drill Passage Scaffolding in `Example.svelte` + Cross-Lesson Term Lookup

**Goal**: Unlock bilingual term explanations on all 262 Drill Passages and add cross-lesson term lookup.

1. **Extend `src/content/glossary.json`** with the missing drill terms selected in Open Questions 2 & 3 (e.g., `كسرة مقدرة`, plus chosen role/builtOn keys).
2. **Update `src/components/Example.svelte` (and a pure helper in `src/lib/` if unit-tested)**:
   - Implement `wordGuide(word, locale)` handling both `Word.guide` and `DrillWord.role` + `analyze(word)` (`state`, `sign`, `builtOn`).
   - Activate whenever `shownLocale() !== 'ar'` (including Help Language toggle on `Examples.svelte:134` and `Quiz.svelte:155`), leaving Arabic-only untouched.
3. **Add `tests/` coverage**:
   - Content test in `tests/content.test.ts`: assert 100% of askable `DrillWord`s (`role`, `state`, `sign`, `builtOn`) resolve to non-empty `en` and `id` glossary entries.
   - Unit test for `wordGuide` / drill term normalization (including `toJarr` / Kufan key preservation and `'verb'` resolution).
4. **Add cross-lesson term lookup** (either inline in `Examples.svelte` or dedicated `Terms.svelte` per Open Question 4).
5. **Verify**: `npm run check && npm test && npm run build`.

---

## 6. Open Questions for Maintainer Approval

1. **Unit 1 beginner definitions (`fil-fail`..`filiyya-ismiyya`)**: Should `glossary.json` enforce one canonical definition per term across all 51 lessons, or should `Explanation` retain an optional per-lesson `glossary` override solely for those 4 `early: true` Unit 1 lessons (where `بُ (bu): short u above the letter` and role-based case explanations scaffold absolute beginners)?
2. **Missing Drill Passage role keys**: Should we add all 10 missing Arabic `DrillWord.role` phrases as first-class entries in `glossary.json` (10 entries), or alias the 7 prepositional/sister roles (`اسم مخفوض بحرف` → `اسم مخفوض`, `اسم «إنّ» أو إحدى أخواتها` → `اسم «إنّ»`, etc.) and add only the 3 `فعل مضارع مرفوع/منصوب/مجزوم` entries (or decompose them)?
3. **Built-on terms (`الفتح`, `الضم`, `الفتح المقدر`, `الكسر`)**: Should `Example.svelte` map `builtOn` vowel forms (`الفتح`, `الضم`, `الفتح المقدر`, `الكسر`) onto existing vowel keys (`فتحة`, `ضمة`, `فتحة مقدرة`, `كسرة`), or should `glossary.json` add distinct `فتح`/`ضم`/`فتح مقدر`/`كسر` entries (and should `src/lib/irab.ts` `BUILT_ON` regex add `الكسر` for `q7-19` `هَذِهِ` and `m45` `إِيَّاكِ`)?
4. **Whole-app term lookup surface**: Should cross-lesson term lookup live inline at the top of `#examples` (reusing the existing search bar and `TERMS` chips), or as a dedicated `#terms` screen linked from `Home.svelte`?
