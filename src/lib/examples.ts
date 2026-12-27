/**
 * Deep Corpus Search module (plain TypeScript, zero Svelte runes):
 * cached Example and Drill Passage indexing + unified corpus search across
 * Examples, Drill Passages, and Glossary terms with practice/try eligibility.
 */
import { createAsyncCache, loadDrillTranslationsMany, loadExplanations, type Explanations } from '../content';
import type { Collection, DrillTranslations, Example, Lesson, Locale, Passage } from '../content/types';
import { appCurriculum, type Curriculum } from './curriculum';
import { searchGlossary, type GlossaryHit } from './glossary';
import type { LearnerProgress } from './progress';
import { normalizeArabicSearch, normalizeLatinSearch } from './text';

export interface Found {
  readonly key: string;
  readonly lesson: Lesson;
  readonly example: Example;
  /** The lesson's explanations, by language. */
  readonly texts: Explanations;
}

interface Searchable {
  readonly words: readonly string[];
  /** What the lesson is about: its title, its id and the i'rab of the words it marks. */
  readonly topic: string;
  readonly irab: string;
  readonly translation: string;
}

export type ExampleEntry = Found & Searchable;

export interface FoundPassage extends Searchable {
  readonly key: string;
  readonly collection: Collection;
  readonly passage: Passage;
  /** Passage translations by locale (omitted for Arabic). */
  readonly translations?: Partial<Record<Locale, string>>;
}

export interface CorpusSearchResult {
  readonly query: string;
  readonly examples: readonly ExampleEntry[];
  readonly passages: readonly FoundPassage[];
  readonly glossaryHits: readonly GlossaryHit[];
  readonly practiceableCount: number;
  readonly practiceKeys: readonly string[];
  readonly hasTryablePassages: boolean;
}

const localeKey = (wanted: readonly Locale[]): string => [...new Set(wanted)].sort().join(',');

/** Creates a cached Example index loader that evicts failed loads so retries succeed. */
export function createIndexLoader(
  load: (lessonId: string, wanted: readonly Locale[]) => Promise<Explanations> = loadExplanations,
  curriculum: Pick<Curriculum, 'lessons'> = appCurriculum,
): (...wanted: Locale[]) => Promise<ExampleEntry[]> {
  const cache = createAsyncCache<ExampleEntry[]>();
  return (...wanted: Locale[]): Promise<ExampleEntry[]> =>
    cache.get(localeKey(wanted), () =>
      Promise.all(
        curriculum.lessons.map(async (lesson) => {
          const texts = await load(lesson.id, wanted);
          return lesson.examples.map((example): ExampleEntry => ({
            key: `${lesson.id}/${example.id}`,
            lesson,
            example,
            texts,
            words: example.words.map((w) => normalizeArabicSearch(w.text)),
            topic:
              normalizeArabicSearch(
                [
                  lesson.title,
                  ...(example.source ? [example.source] : []),
                  ...example.words.filter((w) => w.focus).map((w) => w.irab),
                ].join(' '),
              ) + ` ${normalizeLatinSearch(lesson.id)}`,
            irab: normalizeArabicSearch(example.words.map((w) => w.irab).join(' ')),
            translation: normalizeLatinSearch(
              Object.values(texts)
                .flatMap(({ content }) => [content.translations?.[example.id], ...(content.glosses?.[example.id] ?? [])])
                .join(' '),
            ),
          }));
        }),
      ).then((all) => all.flat()),
    );
}

const defaultIndexLoader = createIndexLoader();

/** Finds translations in any of `wanted`. Cached per locale set so revisiting `#examples` is instant. */
export function loadIndex(...wanted: Locale[]): Promise<ExampleEntry[]> {
  return defaultIndexLoader(...wanted);
}

/** Builds the base Arabic-only Drill Passage index from `curriculum.drills`. */
export function buildPassageIndex(
  curriculum: Pick<Curriculum, 'drills'> = appCurriculum,
): readonly FoundPassage[] {
  return (Object.entries(curriculum.drills) as [Collection, readonly Passage[]][]).flatMap(([collection, list]) =>
    list.map((passage) => ({
      key: `drill/${passage.id}`,
      collection,
      passage,
      words: passage.words.map((w) => normalizeArabicSearch(w.text)),
      topic: normalizeArabicSearch(passage.source),
      irab: normalizeArabicSearch(passage.words.map((w) => w.irab).join(' ')),
      translation: '',
    })),
  );
}

/** The passages, found by where they are from too (Arabic only). */
export const passageIndex: readonly FoundPassage[] = buildPassageIndex();

/** Creates a cached passage index loader that includes translations for `wanted` and evicts failures. */
export function createPassageIndexLoader(
  load: (wanted: readonly Locale[]) => Promise<Partial<Record<Locale, DrillTranslations>>> = loadDrillTranslationsMany,
  baseIndex: readonly FoundPassage[] = passageIndex,
): (...wanted: Locale[]) => Promise<FoundPassage[]> {
  const cache = createAsyncCache<FoundPassage[]>();
  return (...wanted: Locale[]): Promise<FoundPassage[]> =>
    cache.get(localeKey(wanted), async () => {
      const byLocale = await load(wanted);
      const entries = Object.entries(byLocale) as [Locale, DrillTranslations][];
      return baseIndex.map((entry): FoundPassage => {
        if (!entries.length) return entry;
        const translations: Partial<Record<Locale, string>> = {};
        for (const [loc, map] of entries) {
          const t = map[entry.passage.id];
          if (t) translations[loc] = t;
        }
        return {
          ...entry,
          translations,
          translation: normalizeLatinSearch(Object.values(translations).join(' ')),
        };
      });
    });
}

const defaultPassageIndexLoader = createPassageIndexLoader();

/** Finds drill passages including translations in any of `wanted`. Cached per locale set. */
export function loadPassageIndex(...wanted: Locale[]): Promise<FoundPassage[]> {
  return defaultPassageIndexLoader(...wanted);
}

/** What may stand before a word without being part of it. */
const PREFIX = /^(?:[وف]?(?:[بك]?ال|لل)|[وفبلك])(?=..)/;
/** Short words are looked for whole: «من» is not the start of «منصوب». */
const startsWord = (text: string, part: string): boolean => ` ${text} `.includes(` ${part}${part.length < 4 ? ' ' : ''}`);

/** How well a sentence fits: 0 for its words, 1 for the lesson's topic, 2 for any other word's i'rab. */
function rank(e: Searchable, query: string): number | null {
  if (/[\u0600-\u06ff]/.test(query)) {
    const asked = normalizeArabicSearch(query);
    if (!asked) return null;
    const parts = asked.split(' ');
    const said = (part: string) =>
      e.words.some((w) => w.startsWith(part) || w.replace(PREFIX, '').startsWith(part.replace(/^ال(?=..)/, '')));
    if (parts.every(said)) return 0;
    // Every i'rab is written with words like «من» and «في».
    if (asked.length < 3) return null;
    if (startsWord(e.topic, asked)) return 1;
    const term = asked.replace(/^ال(?=..)/, '');
    if (startsWord(e.topic, term)) return 1;
    return startsWord(e.irab, term) ? 2 : null;
  }
  const parts = normalizeLatinSearch(query).split(' ').filter(Boolean);
  if (!parts.length) return null;
  if (startsWord(e.topic, parts.join(' '))) return 1;
  return parts.every((p) => startsWord(e.translation, p)) ? 0 : null;
}

/** The sentences that fit, best first and then in the order they were in. */
export function searchExamples<T extends Searchable>(index: readonly T[], query: string): T[] {
  return index
    .flatMap((e) => {
      const r = rank(e, query);
      return r === null ? [] : [{ e, r }];
    })
    .sort((a, b) => a.r - b.r)
    .map(({ e }) => e);
}

/**
 * Unified corpus search across Examples, Drill Passages, and Glossary terms,
 * including Learner Progress eligibility for practice and free drill launches.
 */
export function searchCorpus(
  query: string,
  options: {
    readonly examples: readonly ExampleEntry[];
    readonly passages: readonly FoundPassage[];
    readonly locale: Locale;
    readonly progress: Pick<LearnerProgress, 'canPractise' | 'closedBy'>;
  },
): CorpusSearchResult {
  const asked = query.trim();
  const examples = asked ? searchExamples(options.examples, asked) : [];
  const passages = asked ? searchExamples(options.passages, asked) : [];
  const glossaryHits = asked ? searchGlossary(asked, options.locale) : [];

  const candidateExamples = asked ? examples : options.examples;
  const practiceable = candidateExamples.filter((e) => !e.example.closing);
  const practiceKeys = practiceable
    .filter((e) => options.progress.canPractise(e.lesson, e.example.id))
    .map((e) => e.key);
  const hasTryablePassages = passages.some((p) => !options.progress.closedBy(p.key));

  return {
    query: asked,
    examples,
    passages,
    glossaryHits,
    practiceableCount: practiceable.length,
    practiceKeys,
    hasTryablePassages,
  };
}
