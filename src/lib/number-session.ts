/**
 * Runs `#drill-numbers` and `#try-numbers` (plain TypeScript, zero Svelte runes):
 * Tap Build and Spot Error in turn over `NUMBER_DRILLS`; what is missed comes back.
 * The quiz of Lesson `adad` and review ask the same presets through the question catalog.
 */
import { startDrill, type DrillRun } from './drill-run';
import {
  NUMBER_DRILLS,
  NUMBERS_LESSON_ID,
  createNumberAuditAttempt,
  createNumberBuildAttempt,
  numberKey,
  type NumberAttempt,
  type NumberDrillPreset,
  type NumberQuestionKind,
} from './number-attempt';
import type { LearnerProgress } from './progress';
import { shuffle } from './question/markup';
import type { Rng } from './question/types';
import { cleanRounds } from './spot-error';

const SESSION_SIZE = 10;

/** `free` is for trying out: it leaves Learner Progress as it is. */
export type NumberSessionMode = 'drill' | 'free';

export interface NumberQueueEntry {
  readonly preset: NumberDrillPreset;
  readonly kind: NumberQuestionKind;
  /** A Spot Error without an error; it stays so when it comes back after a miss. */
  readonly clean: boolean;
}

export type NumberSession = DrillRun<NumberQueueEntry, NumberAttempt>;

export interface NumberSessionInput {
  readonly mode: NumberSessionMode;
  readonly progress: LearnerProgress;
  readonly rng?: Rng;
  readonly onStep?: () => void;
}

export interface NumberOverview {
  readonly unlocked: boolean;
  readonly answered: number;
  readonly total: number;
}

export function createNumberSession({ mode, progress, rng = Math.random, onStep }: NumberSessionInput): NumberSession {
  return startDrill<NumberQueueEntry, NumberAttempt>({
    onStep,
    entries() {
      const rank = (p: NumberDrillPreset) => (mode === 'drill' ? progress.question(numberKey(p.id)).rank : 0);
      const picked = shuffle(NUMBER_DRILLS, rng)
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, SESSION_SIZE);
      // Tap Build and Spot Error strictly in turn.
      const clean = cleanRounds(Math.floor(picked.length / 2), rng);
      return picked.map((preset, i) =>
        i % 2 === 0 ? { preset, kind: 'build', clean: false } : { preset, kind: 'audit', clean: clean[(i - 1) / 2]! },
      );
    },
    start: ({ preset, kind, clean }) =>
      kind === 'build' ? createNumberBuildAttempt(preset, rng) : createNumberAuditAttempt(preset, { clean, rng }),
    finish(attempt, isRetry) {
      const correct = !attempt.missed;
      if (mode === 'drill' && !isRetry) progress.record({ type: 'answer', key: attempt.key, correct });
      return correct;
    },
  });
}

/** Unlock and progress of the numbers card in `#drills`. */
export function numberDrillOverview(progress: LearnerProgress): NumberOverview {
  return {
    unlocked: Boolean(progress.snapshot().lessons.get(NUMBERS_LESSON_ID)?.done),
    answered: NUMBER_DRILLS.filter((p) => progress.question(numberKey(p.id)).box > 0).length,
    total: NUMBER_DRILLS.length,
  };
}
