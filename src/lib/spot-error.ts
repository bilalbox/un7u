/**
 * What the Spot Error drills share, over numbers and over Drill Passages:
 * where errors hide, and what a round does with each tap.
 */
import { shuffle } from './question/markup';
import type { Rng } from './question/types';

/** One of a list that is not empty, at random. */
export const pickOne = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)]!;

/**
 * Which of `count` rounds have no error: about a quarter, at least one, at no fixed place.
 * A round on its own has none one time in four.
 */
export function cleanRounds(count: number, rng: Rng): readonly boolean[] {
  const rounds = Array.from({ length: count }, (_, i) => i);
  if (count < 2) return rounds.map(() => rng() < 0.25);
  const clean = new Set(shuffle(rounds, rng).slice(0, Math.max(1, Math.round(count / 4))));
  return rounds.map((i) => clean.has(i));
}

/** A round of Spot Error: it ends when the error is tapped, or when "all correct" is and there is none. */
export interface Hunt {
  readonly hasError: boolean;
  readonly missed: boolean;
  readonly resolved: boolean;
  /** "All correct" was tapped although there is an error. */
  readonly wrongAllRight: boolean;
  tap(isError: boolean): HuntStep;
  tapAllRight(): HuntStep;
}

export interface HuntStep {
  readonly next: Hunt;
  readonly hit: boolean;
}

function makeHunt(s: Pick<Hunt, 'hasError' | 'missed' | 'resolved' | 'wrongAllRight'>): Hunt {
  const self: Hunt = {
    ...s,
    tap(isError) {
      if (s.resolved) return { next: self, hit: false };
      return { next: makeHunt({ ...s, ...(isError ? { resolved: true } : { missed: true }) }), hit: isError };
    },
    tapAllRight() {
      if (s.resolved) return { next: self, hit: false };
      if (!s.hasError) return { next: makeHunt({ ...s, resolved: true }), hit: true };
      return { next: makeHunt({ ...s, missed: true, wrongAllRight: true }), hit: false };
    },
  };
  return self;
}

export const startHunt = (hasError: boolean): Hunt =>
  makeHunt({ hasError, missed: false, resolved: false, wrongAllRight: false });
