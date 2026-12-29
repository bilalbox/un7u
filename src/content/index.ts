import hadith from './drills/hadith.json';
import hikam from './drills/hikam.json';
import rawGlossary from './glossary.json';
import quran from './drills/quran.json';
import rawTitles from './titles.json';
import type { Collection, DrillTranslations, Explanation, Glossary, Lesson, Locale, Passage, TitleGlosses } from './types';

export const glossary: Glossary = rawGlossary;
export const titleGlosses: TitleGlosses = rawTitles;

export const UNITS: Record<number, string> = {
  1: 'الجملة البسيطة',
  2: 'الكلام والإعراب',
  3: 'علامات الإعراب',
  4: 'الأفعال',
  5: 'المرفوعات',
  6: 'التوابع',
  7: 'المنصوبات',
  8: 'المخفوضات',
  9: 'الجمل وأشباه الجمل',
  10: 'العدد والمعدود',
};

export const drills: Record<Collection, Passage[]> = { quran, hadith, hikam };

const core = import.meta.glob<Lesson>('./lessons/*/core.json', { eager: true, import: 'default' });
const explanations = import.meta.glob<Explanation>('./lessons/*/{ar,en,id}.json', {
  import: 'default',
});
const drillTranslations = import.meta.glob<DrillTranslations>('./drills/{en,id}.json', {
  import: 'default',
});

/** Folder name (`01-kalam`) by lesson id; folders sort into teaching order. */
const folders = new Map<string, string>();

export const lessons: Lesson[] = Object.keys(core)
  .sort()
  .map((path) => {
    const lesson = core[path]!;
    folders.set(lesson.id, path.split('/')[2]!);
    return lesson;
  });

const byId = new Map(lessons.map((l) => [l.id, l]));

export const getLesson = (id: string): Lesson | undefined => byId.get(id);
export const lessonNumber = (id: string): number => lessons.findIndex((l) => l.id === id) + 1;
export const nextLesson = (id: string): Lesson | undefined => lessons[lessonNumber(id)];

/** Languages that have at least one explanation file. */
export const locales: Locale[] = (['ar', 'en', 'id'] as const).filter((l) =>
  Object.keys(explanations).some((path) => path.endsWith(`/${l}.json`)),
);

/**
 * Shared failure-evicting async cache: concurrent callers share one in-flight
 * Promise, settled values return the exact same Promise (preventing UI remounts),
 * and rejections evict themselves so subsequent retries succeed.
 */
export function createAsyncCache<T>(): {
  get(key: string, load: () => Promise<T>): Promise<T>;
  clear(): void;
} {
  const cache = new Map<string, Promise<T>>();
  return {
    get(key: string, load: () => Promise<T>): Promise<T> {
      let pending = cache.get(key);
      if (!pending) {
        pending = Promise.resolve()
          .then(load)
          .catch((err) => {
            if (cache.get(key) === pending) cache.delete(key);
            throw err;
          });
        cache.set(key, pending);
      }
      return pending;
    },
    clear() {
      cache.clear();
    },
  };
}

export interface Explained {
  readonly locale: Locale;
  readonly content: Explanation;
}

/** One lesson's explanations, by the language asked for. */
export type Explanations = Partial<Record<Locale, Explained>>;

export interface ContentLoader {
  loadExplanation(id: string, locale: Locale): Promise<Explained>;
  loadExplanations(id: string, wanted: readonly Locale[]): Promise<Explanations>;
  loadDrillTranslations(locale: Locale): Promise<DrillTranslations | undefined>;
  loadDrillTranslationsMany(wanted: readonly Locale[]): Promise<Partial<Record<Locale, DrillTranslations>>>;
}

const localeKey = (wanted: readonly Locale[]): string => [...new Set(wanted)].sort().join(',');

/** Creates a cached, failure-evicting content loader over raw lesson and drill translation fetchers. */
export function createContentLoader(raw: {
  fetchExplanation(id: string, locale: Locale): Promise<Explained>;
  fetchDrillTranslations(locale: Locale): Promise<DrillTranslations | undefined>;
}): ContentLoader {
  const oneExplanation = createAsyncCache<Explained>();
  const manyExplanations = createAsyncCache<Explanations>();
  const oneDrill = createAsyncCache<DrillTranslations | undefined>();
  const manyDrills = createAsyncCache<Partial<Record<Locale, DrillTranslations>>>();

  const loadExplanation = (id: string, locale: Locale): Promise<Explained> =>
    oneExplanation.get(`${id}:${locale}`, () => raw.fetchExplanation(id, locale));

  const loadExplanations = (id: string, wanted: readonly Locale[]): Promise<Explanations> => {
    const unique = [...new Set(wanted)].sort();
    return manyExplanations.get(`${id}:${unique.join(',')}`, async () =>
      Object.fromEntries(await Promise.all(unique.map(async (l) => [l, await loadExplanation(id, l)] as const))),
    );
  };

  const loadDrillTranslations = (locale: Locale): Promise<DrillTranslations | undefined> =>
    oneDrill.get(locale, () => raw.fetchDrillTranslations(locale));

  const loadDrillTranslationsMany = (
    wanted: readonly Locale[],
  ): Promise<Partial<Record<Locale, DrillTranslations>>> => {
    const unique = [...new Set(wanted)].sort();
    return manyDrills.get(localeKey(unique), async () => {
      const loaded = await Promise.all(
        unique.map(async (l) => {
          const map = await loadDrillTranslations(l);
          return map ? ([l, map] as const) : null;
        }),
      );
      return Object.fromEntries(loaded.filter((e): e is readonly [Locale, DrillTranslations] => e !== null));
    });
  };

  return {
    loadExplanation,
    loadExplanations,
    loadDrillTranslations,
    loadDrillTranslationsMany,
  };
}

export const defaultContentLoader: ContentLoader = createContentLoader({
  async fetchExplanation(id: string, locale: Locale): Promise<Explained> {
    const path = (l: Locale) => `./lessons/${folders.get(id)}/${l}.json`;
    const used = explanations[path(locale)] ? locale : 'ar';
    return { locale: used, content: await explanations[path(used)]!() };
  },
  async fetchDrillTranslations(locale: Locale): Promise<DrillTranslations | undefined> {
    const load = drillTranslations[`./drills/${locale}.json`];
    return load ? await load() : undefined;
  },
});

/** Explanations in `locale`, or in Arabic where the lesson is not translated yet. Cached with failure eviction. */
export const loadExplanation = (id: string, locale: Locale): Promise<Explained> =>
  defaultContentLoader.loadExplanation(id, locale);

/** Explanations in several languages at once, so that a page can switch without loading. Cached with failure eviction. */
export const loadExplanations = (id: string, wanted: readonly Locale[]): Promise<Explanations> =>
  defaultContentLoader.loadExplanations(id, wanted);

/** Drill passage translations in `locale`, or `undefined` when none exist (e.g. Arabic). Cached with failure eviction. */
export const loadDrillTranslations = (locale: Locale): Promise<DrillTranslations | undefined> =>
  defaultContentLoader.loadDrillTranslations(locale);

/** Drill passage translations by locale, for every translated language in `wanted`. Cached with failure eviction. */
export const loadDrillTranslationsMany = (
  wanted: readonly Locale[],
): Promise<Partial<Record<Locale, DrillTranslations>>> =>
  defaultContentLoader.loadDrillTranslationsMany(wanted);
