import type { Collection, Lesson, Locale, Passage, VocabWord } from '../../content/types';
import {
  authoredFor,
  authoredKey,
  buildMetRoles,
  derivedFor,
  drillItemFor,
  drillKey,
  labelsFor,
  lessonQuizFor,
  numberItemFor,
  wordItemFor,
  wordKey,
} from './builders';
import { NUMBER_DRILLS, NUMBERS_LESSON_ID, numberKey } from '../number-attempt';
import { cleanRounds } from '../spot-error';
import { questionPlainTexts, shuffle as rawShuffle, spread as rawSpread } from './markup';
import type {
  AskedChoice,
  AskedLabel,
  CatalogOptions,
  DerivedOptions,
  DrillItemOptions,
  Item,
  KeyTarget,
  QuestionCatalog,
  QuestionCurriculum,
  ResolveContext,
  Rng,
} from './types';

export function createQuestionCatalog(
  curriculum: QuestionCurriculum,
  options: CatalogOptions = {},
): QuestionCatalog {
  const defaultRng: Rng = options.rng ?? Math.random;
  const lessonsById = new Map(curriculum.lessons.map((l) => [l.id, l]));
  const metBy = buildMetRoles(curriculum.lessons);
  const vocabulary = curriculum.vocabulary ?? [];

  // Index Drill Passages by id and prerequisite Lesson id.
  const passageById = new Map<string, { collection: Collection; passage: Passage }>();
  const drillKeysByLesson = new Map<string, string[]>();
  for (const [collection, list] of Object.entries(curriculum.drills) as [Collection, readonly Passage[]][]) {
    for (const passage of list) {
      passageById.set(passage.id, { collection, passage });
      passage.words.forEach((w, n) => {
        if (!w.role) return;
        const key = drillKey(passage.id, n);
        for (const id of w.needs ?? []) {
          const arr = drillKeysByLesson.get(id);
          if (arr) arr.push(key);
          else drillKeysByLesson.set(id, [key]);
        }
      });
    }
  }

  // Numbers are to their lesson what Drill Passage words are to the others.
  const numberByKey = new Map(
    lessonsById.has(NUMBERS_LESSON_ID) ? NUMBER_DRILLS.map((p) => [numberKey(p.id), p] as const) : [],
  );
  if (numberByKey.size) {
    drillKeysByLesson.set(NUMBERS_LESSON_ID, [...(drillKeysByLesson.get(NUMBERS_LESSON_ID) ?? []), ...numberByKey.keys()]);
  }

  const authoredKeysByLesson = new Map(
    curriculum.lessons.map((l) => [l.id, l.questions.map((q) => authoredKey(l.id, q.id))] as const),
  );

  // Lazily computed authoritative set of every currently askable persisted key.
  let cachedActive: Set<string> | null = null;
  function getActiveKeys(): ReadonlySet<string> {
    if (!cachedActive) {
      const set = new Set<string>();
      for (const lesson of curriculum.lessons) {
        const met = metBy.get(lesson.id) ?? new Set<string>();
        for (const key of authoredKeysByLesson.get(lesson.id)!) set.add(key);
        for (const item of derivedFor(lesson, met)) set.add(item.key);
      }
      for (const [, { passage }] of passageById) {
        passage.words.forEach((w, n) => {
          if (w.role) set.add(drillKey(passage.id, n));
        });
      }
      for (const key of numberByKey.keys()) set.add(key);
      cachedActive = set;
    }
    return cachedActive;
  }

  const getLesson = (lessonOrId: Lesson | string): Lesson | undefined =>
    typeof lessonOrId === 'string' ? lessonsById.get(lessonOrId) : lessonOrId;

  const metOf = (lesson: Lesson): ReadonlySet<string> => metBy.get(lesson.id) ?? new Set<string>();

  return {
    get activeKeys() {
      return getActiveKeys();
    },
    isActiveKey(key: string): boolean {
      return getActiveKeys().has(key);
    },
    keyOf(target: KeyTarget): string {
      switch (target.kind) {
        case 'authored':
          return authoredKey(target.lessonId, target.questionId);
        case 'drill':
          return drillKey(target.passageId, target.wordIndex);
        case 'number':
          return numberKey(target.presetId);
        case 'warmup':
          return wordKey(target.wordId);
      }
    },
    authoredKeys(lessonId: string): readonly string[] {
      return authoredKeysByLesson.get(lessonId) ?? [];
    },
    drillKeysForLesson(lessonId: string): readonly string[] {
      return drillKeysByLesson.get(lessonId) ?? [];
    },
    authored(lessonOrId: Lesson | string): Item[] {
      const lesson = getLesson(lessonOrId);
      return lesson ? authoredFor(lesson) : [];
    },
    labels(lessonOrId: Lesson | string, opts?: { readonly rng?: Rng }): Item<AskedLabel>[] {
      const lesson = getLesson(lessonOrId);
      return lesson ? labelsFor(lesson, metOf(lesson), opts?.rng ?? defaultRng) : [];
    },
    derived(lessonOrId: Lesson | string, opts?: DerivedOptions): Item[] {
      const lesson = getLesson(lessonOrId);
      return lesson ? derivedFor(lesson, metOf(lesson), opts?.levelOf, opts?.rng ?? defaultRng) : [];
    },
    lessonQuiz(lessonOrId: Lesson | string, opts?: DerivedOptions): Item[] {
      const lesson = getLesson(lessonOrId);
      return lesson ? lessonQuizFor(lesson, metOf(lesson), opts?.levelOf, opts?.rng ?? defaultRng) : [];
    },
    drillItem(
      collection: Collection,
      passage: Passage,
      wordIndex: number,
      opts: DrillItemOptions,
    ): Item {
      return drillItemFor(collection, passage, wordIndex, { ...opts, rng: opts.rng ?? defaultRng });
    },
    wordItem(
      word: VocabWord,
      locale: Exclude<Locale, 'ar'>,
      opts?: { readonly rng?: Rng },
    ): Item<AskedChoice> {
      return wordItemFor(word, locale, vocabulary, opts?.rng ?? defaultRng);
    },
    resolve(key: string, ctx: ResolveContext = {}): Item | undefined {
      const rng = ctx.rng ?? defaultRng;
      const parts = key.split('/');
      if (parts[0] === 'drill' && parts.length === 3) {
        const entry = passageById.get(parts[1]!);
        const wordIndex = Number(parts[2]);
        if (!entry || !Number.isInteger(wordIndex) || !entry.passage.words[wordIndex]?.role) return undefined;
        return drillItemFor(entry.collection, entry.passage, wordIndex, {
          seen: ctx.seenOf?.(key) ?? 0,
          level: ctx.levelOf?.(key) ?? 0,
          knownRoles: ctx.knownRoles ?? new Set<string>(),
          rng,
        });
      }
      const preset = numberByKey.get(key);
      if (preset) {
        const form = (ctx.seenOf?.(key) ?? 0) % 2 === 0 ? 'build' : 'audit';
        return numberItemFor(preset, form, form === 'audit' && cleanRounds(1, rng)[0]!, lessonsById.get(NUMBERS_LESSON_ID));
      }
      if (parts.length !== 2) return undefined;
      const lesson = lessonsById.get(parts[0]!);
      if (!lesson) return undefined;
      return (
        authoredFor(lesson).find((i) => i.key === key) ??
        derivedFor(lesson, metOf(lesson), ctx.levelOf, rng).find((i) => i.key === key)
      );
    },
    shuffle<T>(list: readonly T[], rng: Rng = defaultRng): T[] {
      return rawShuffle(list, rng);
    },
    spread<T extends Item>(items: readonly T[], rng: Rng = defaultRng): T[] {
      return rawSpread(items, rng);
    },
    plainTexts(lessonOrId: Lesson | string): readonly string[] {
      const lesson = getLesson(lessonOrId);
      return lesson ? lesson.questions.flatMap(questionPlainTexts) : [];
    },
    arabicWords(lessonOrId: Lesson | string): readonly string[] {
      const lesson = getLesson(lessonOrId);
      if (!lesson) return [];
      return [
        ...lesson.examples.flatMap((e) => e.words.map((w) => w.text)),
        ...lesson.questions.flatMap(questionPlainTexts).join(' ').split(/[^\u0621-\u0652]+/),
      ];
    },
  };
}
