/**
 * Deep Curriculum module (plain TypeScript, zero Svelte runes, zero storage).
 * Owns static indexing over Lessons, Drill Passages, Warm-Up vocabulary,
 * QuestionCatalog, and quiz-spoiler (`askedIn`) relationships.
 */
import { drills as defaultDrills, lessons as defaultLessons } from '../content';
import type { Collection, Lesson, Passage, VocabWord } from '../content/types';
import wordsList from '../content/words.json';
import type { ProgressCurriculum } from './progress';
import { createQuestionCatalog, type QuestionCatalog } from './question';
import { bare } from './text';

export interface CurriculumInput {
  readonly lessons: readonly Lesson[];
  readonly drills: Readonly<Record<Collection, readonly Passage[]>>;
  readonly vocabulary: readonly VocabWord[];
}

export interface Curriculum extends ProgressCurriculum {
  readonly vocabulary: readonly VocabWord[];
  readonly catalog: QuestionCatalog;
  getLesson(id: string): Lesson | undefined;
  lessonNumber(id: string): number;
  nextLesson(id: string): Lesson | undefined;
}

const letters = (s: string): string => bare(s).split(/[^\u0621-\u064a]+/).filter(Boolean).join(' ');

function buildAskedIn(
  lessons: readonly Lesson[],
  drills: Readonly<Record<Collection, readonly Passage[]>>,
  catalog: QuestionCatalog,
): ReadonlyMap<string, readonly Lesson[]> {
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
  for (const lesson of lessons) {
    for (const example of lesson.examples) {
      if (!example.closing) look(`${lesson.id}/${example.id}`, example.words);
    }
  }
  for (const list of Object.values(drills)) {
    for (const passage of list) {
      look(`drill/${passage.id}`, passage.words);
    }
  }
  return map;
}

export function createCurriculum(input: CurriculumInput): Curriculum {
  const { lessons, drills, vocabulary } = input;
  const catalog = createQuestionCatalog({ lessons, drills, vocabulary });
  const askedIn = buildAskedIn(lessons, drills, catalog);
  const byId = new Map(lessons.map((l) => [l.id, l]));
  const indexById = new Map(lessons.map((l, i) => [l.id, i]));

  return {
    lessons,
    drills,
    vocabulary,
    catalog,
    askedIn,
    getLesson: (id) => byId.get(id),
    lessonNumber: (id) => (indexById.get(id) ?? -1) + 1,
    nextLesson: (id) => {
      const idx = indexById.get(id);
      return idx === undefined ? undefined : lessons[idx + 1];
    },
    authoredKeys: (id) => catalog.authoredKeys(id),
    drillKeysForLesson: (id) => catalog.drillKeysForLesson(id),
    drillKey: (passageId, wordIndex) => catalog.keyOf({ kind: 'drill', passageId, wordIndex }),
    isActiveKey: (key) => catalog.isActiveKey(key),
  };
}

/** App-wide Curriculum wired to the static Lessons, Drill Passages, and Warm-Up vocabulary. */
export const appCurriculum: Curriculum = createCurriculum({
  lessons: defaultLessons,
  drills: defaultDrills,
  vocabulary: wordsList as VocabWord[],
});
