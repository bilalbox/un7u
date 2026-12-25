import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drills, getLesson, lessons } from '../src/content';
import { drillKey } from '../src/lib/drills';
import { answer, masteries, masteryOf, meanMastery, resetProgress, saveQuiz, statusOf } from '../src/lib/progress.svelte';
import { authored, type Item } from '../src/lib/questions';
import { wholePercent } from '../src/ui';

const DAY = 86_400_000;
const first = getLesson('fil-fail')!;
const hal = getLesson('hal')!;
const halWords = Object.values(drills)
  .flat()
  .flatMap((p) => p.words.flatMap((w, n) => (w.role && w.needs!.includes('hal') ? [drillKey(p, n)] : [])));

const right = (keys: string[], correct = true) => keys.forEach((key) => answer({ key } as Item, correct));
const written = (l: typeof hal) => authored(l).map((i) => i.key);
/** Right on three due days: at once, after a day, and after three more. */
function known(keys: string[]) {
  for (const wait of [0, 1, 3]) {
    vi.setSystemTime(Date.now() + wait * DAY);
    right(keys);
  }
}

describe('mastery of a lesson', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 0, 1, 12) });
    await resetProgress();
  });
  afterEach(() => void vi.useRealTimers());

  it('starts at nothing and grows with each day its questions are right', () => {
    expect(masteryOf(first)).toBe(0);
    right(written(first));
    expect(masteryOf(first)).toBeCloseTo(1 / 3);
    right(written(first));
    expect(masteryOf(first)).toBeCloseTo(1 / 3);
    vi.setSystemTime(Date.now() + DAY);
    right(written(first));
    expect(masteryOf(first)).toBeCloseTo(2 / 3);
  });
  it('is complete from questions alone only where the passages do not use the lesson', () => {
    known(written(first));
    known(written(hal));
    expect(masteryOf(first)).toBe(1);
    expect(masteryOf(hal)).toBe(0.5);
    known(halWords);
    expect(masteryOf(hal)).toBe(1);
  });
  it('grows with each new word parsed in a passage, and drops when one is missed', () => {
    right(halWords.slice(0, 1));
    const one = masteryOf(hal);
    right(halWords.slice(1, 2));
    expect(one).toBeGreaterThan(0);
    expect(masteryOf(hal)).toBeGreaterThan(one);
    vi.setSystemTime(Date.now() + DAY);
    right(halWords.slice(1, 2), false);
    expect(masteryOf(hal)).toBeCloseTo(one);
  });
  it('does not ask for every word of a common lesson', () => {
    const keys = Object.values(drills)
      .flat()
      .flatMap((p) => p.words.flatMap((w, n) => (w.role && w.needs!.includes('fail') ? [drillKey(p, n)] : [])));
    expect(keys.length).toBeGreaterThan(20);
    right(keys.slice(0, 20));
    const some = masteryOf(getLesson('fail')!);
    right(keys.slice(20, 25));
    expect(masteryOf(getLesson('fail')!)).toBeGreaterThan(some);
    known(keys.slice(0, 20));
    expect(masteryOf(getLesson('fail')!)).toBe(0.5);
  });
  it('is called mastered only when it is full', () => {
    saveQuiz('hal', 1);
    known(written(hal));
    expect(statusOf(hal)).toBe('done');
    known(halWords);
    expect(statusOf(hal)).toBe('mastered');
  });
  it('is averaged over lessons, and kept for comparison', () => {
    const before = masteries();
    known(written(first));
    expect(before.get('fil-fail')).toBe(0);
    expect(masteries().get('fil-fail')).toBe(1);
    expect(meanMastery(lessons)).toBeCloseTo(1 / lessons.length);
  });
});

it('shows any start as at least 1%, and 100% only when full', () => {
  expect([0, 0.0003, 0.29, 0.999, 1].map(wholePercent)).toEqual([0, 1, 29, 99, 100]);
});
