/**
 * Pure, cached Example and Drill Passage search index + quiz-spoiler gating
 * (`askedIn`). Zero Svelte runes and zero navigation side-channels.
 */
import { drills, lessons, loadExplanations, type Explanations } from '../content';
import type { Collection, Example, Lesson, Locale, Passage } from '../content/types';
import { catalog } from './catalog';
import { bare, normalize, toJarr } from './text';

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

type Entry = Found & Searchable;

export interface FoundPassage extends Searchable {
  readonly key: string;
  readonly collection: Collection;
  readonly passage: Passage;
}

/** Either term for the genitive finds both. */
const arabic = (s: string): string => normalize(toJarr(s));
/** Without the marks of a transliteration, so that "fāʿil" and "fa'il" are "fail". */
const latin = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f'’‘ʿʾ*]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Creates a cached index loader that evicts failed loads so a subsequent attempt can retry. */
export function createIndexLoader(
  load: (lessonId: string, wanted: Locale[]) => Promise<Explanations> = loadExplanations,
): (...wanted: Locale[]) => Promise<Entry[]> {
  const indexCache = new Map<string, Promise<Entry[]>>();
  return (...wanted: Locale[]): Promise<Entry[]> => {
    const cacheKey = [...new Set(wanted)].sort().join(',');
    let pending = indexCache.get(cacheKey);
    if (!pending) {
      pending = Promise.all(
        lessons.map(async (lesson) => {
          const texts = await load(lesson.id, wanted);
          return lesson.examples.map((example): Entry => ({
            key: `${lesson.id}/${example.id}`,
            lesson,
            example,
            texts,
            words: example.words.map((w) => arabic(w.text)),
            topic: arabic([lesson.title, ...example.words.filter((w) => w.focus).map((w) => w.irab)].join(' ')) + ` ${latin(lesson.id)}`,
            irab: arabic(example.words.map((w) => w.irab).join(' ')),
            translation: latin(
              Object.values(texts)
                .flatMap(({ content }) => [content.translations?.[example.id], ...(content.glosses?.[example.id] ?? [])])
                .join(' '),
            ),
          }));
        }),
      )
        .then((all) => all.flat())
        .catch((err) => {
          if (indexCache.get(cacheKey) === pending) indexCache.delete(cacheKey);
          throw err;
        });
      indexCache.set(cacheKey, pending);
    }
    return pending;
  };
}

const defaultIndexLoader = createIndexLoader();

/** Finds translations in any of `wanted`. Cached per locale set so revisiting `#examples` is instant. */
export function loadIndex(...wanted: Locale[]): Promise<Entry[]> {
  return defaultIndexLoader(...wanted);
}

/** The passages, found by where they are from too. */
export const passageIndex: readonly FoundPassage[] = (Object.entries(drills) as [Collection, Passage[]][]).flatMap(
  ([collection, list]) =>
    list.map((passage) => ({
      key: `drill/${passage.id}`,
      collection,
      passage,
      words: passage.words.map((w) => arabic(w.text)),
      topic: arabic(passage.source),
      irab: arabic(passage.words.map((w) => w.irab).join(' ')),
      translation: '',
    })),
);

/** What may stand before a word without being part of it. */
const PREFIX = /^(?:[وف]?(?:[بك]?ال|لل)|[وفبلك])(?=..)/;
/** Short words are looked for whole: «من» is not the start of «منصوب». */
const startsWord = (text: string, part: string): boolean => ` ${text} `.includes(` ${part}${part.length < 4 ? ' ' : ''}`);

/** How well a sentence fits: 0 for its words, 1 for the lesson's topic, 2 for any other word's i'rab. */
function rank(e: Searchable, query: string): number | null {
  if (/[\u0600-\u06ff]/.test(query)) {
    const asked = arabic(query);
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
  const parts = latin(query).split(' ').filter(Boolean);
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

const letters = (s: string): string => bare(s).split(/[^\u0621-\u064a]+/).filter(Boolean).join(' ');

/**
 * Examples and passages whose very sentence a written question asks about, by the lessons that
 * ask. Their i'rab is not shown in the search before those lessons are complete.
 */
export const askedIn: ReadonlyMap<string, readonly Lesson[]> = (() => {
  const asked = lessons.map((lesson) => ({
    lesson,
    texts: catalog.plainTexts(lesson).map((t) => ` ${letters(t)} `),
  }));
  const map = new Map<string, Lesson[]>();
  const look = (key: string, words: readonly { text: string }[]) => {
    const sentence = ` ${letters(words.map((w) => w.text).join(' '))} `;
    const found = asked.filter((a) => a.texts.some((t) => t.includes(sentence))).map((a) => a.lesson);
    if (found.length) map.set(key, found);
  };
  for (const lesson of lessons) for (const example of lesson.examples) look(`${lesson.id}/${example.id}`, example.words);
  for (const { key, passage } of passageIndex) look(key, passage.words);
  return map;
})();
