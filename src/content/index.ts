import hadith from './drills/hadith.json';
import hikam from './drills/hikam.json';
import rawGlossary from './glossary.json';
import quran from './drills/quran.json';
import type { Collection, DrillTranslations, Explanation, Glossary, Lesson, Locale, Passage } from './types';

export const glossary: Glossary = rawGlossary;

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

/** Explanations in `locale`, or in Arabic where the lesson is not translated yet. */
export async function loadExplanation(
  id: string,
  locale: Locale,
): Promise<{ locale: Locale; content: Explanation }> {
  const path = (l: Locale) => `./lessons/${folders.get(id)}/${l}.json`;
  const used = explanations[path(locale)] ? locale : 'ar';
  return { locale: used, content: await explanations[path(used)]!() };
}

export type Explained = Awaited<ReturnType<typeof loadExplanation>>;
/** One lesson's explanations, by the language asked for. */
export type Explanations = Partial<Record<Locale, Explained>>;

/** Explanations in several languages at once, so that a page can switch without loading. */
export const loadExplanations = async (id: string, wanted: Locale[]): Promise<Explanations> =>
  Object.fromEntries(await Promise.all(wanted.map(async (l) => [l, await loadExplanation(id, l)] as const)));

/** Drill passage translations in `locale`, or `undefined` when none exist (e.g. Arabic). */
export async function loadDrillTranslations(locale: Locale): Promise<DrillTranslations | undefined> {
  const load = drillTranslations[`./drills/${locale}.json`];
  return load ? await load() : undefined;
}

/** Drill passage translations by locale, for every translated language in `wanted`. */
export async function loadDrillTranslationsMany(
  wanted: readonly Locale[],
): Promise<Partial<Record<Locale, DrillTranslations>>> {
  const loaded = await Promise.all(
    wanted.map(async (l) => {
      const map = await loadDrillTranslations(l);
      return map ? ([l, map] as const) : null;
    }),
  );
  return Object.fromEntries(loaded.filter((e): e is readonly [Locale, DrillTranslations] => e !== null));
}

/**
 * Resolves a lesson's ordered glossary entries for `locale`, merging optional
 * per-lesson overrides on top of `glossary.json`. Returns `undefined` for `'ar'`
 * or when `lesson.terms` is absent.
 */
export function resolveGlossary(
  lesson: Lesson,
  locale: Locale,
  overrides?: Record<string, string>,
): Record<string, string> | undefined {
  if (locale === 'ar' || !lesson.terms) return undefined;
  const resolved: Record<string, string> = {};
  for (const term of lesson.terms) {
    const def = overrides?.[term] ?? glossary[term]?.[locale];
    if (def !== undefined) resolved[term] = def;
  }
  return resolved;
}
