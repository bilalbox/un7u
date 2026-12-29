/**
 * Which Drill Passages there are to choose from, and which of their words are open to a
 * learner. Shared by the mixed drills (`session.ts`) and Formula Tape and Spot Error
 * (`passage-drill.ts`), so that both ask the same words.
 */
import type { Collection, DrillWord, Passage } from '../content/types';
import type { Curriculum } from './curriculum';
import type { LearnerProgress } from './progress';

export interface PooledPassage {
  readonly collection: Collection;
  readonly passage: Passage;
}

/** The passages of one collection, or of all. */
export const drillPool = (drills: Curriculum['drills'], only?: Collection): readonly PooledPassage[] =>
  (Object.entries(drills) as [Collection, readonly Passage[]][])
    .filter(([collection]) => !only || only === collection)
    .flatMap(([collection, list]) => list.map((passage) => ({ collection, passage })));

/** Whether a word has a role to ask, and its lessons are done; with `lessonId`, whether it needs that lesson too. */
export const isOpenDrillWord = (word: DrillWord, progress: LearnerProgress, lessonId?: string): boolean =>
  Boolean(word.role) &&
  (!lessonId || (word.needs?.includes(lessonId) ?? false)) &&
  progress.missingFor(word).length === 0;
