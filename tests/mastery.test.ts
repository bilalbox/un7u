import { describe, expect, it } from 'vitest';
import { getLesson, lessons } from '../src/content';
import { catalog } from '../src/lib/catalog';
import { createClock, openLearnerProgress, type LearnerProgress } from '../src/lib/progress';
import { appCurriculum } from '../src/lib/progress.svelte';
import { wholePercent } from '../src/ui';

const first = getLesson('fil-fail')!;
const hal = getLesson('hal')!;
const halWords = [...catalog.drillKeysForLesson('hal')];
const written = (l: typeof hal) => catalog.authoredKeys(l.id);

async function fresh() {
  const clock = createClock(new Date(2026, 0, 1, 12));
  const progress = await openLearnerProgress({ curriculum: appCurriculum, clock: clock.now });
  const answerKeys = (keys: readonly string[], correct = true) =>
    keys.forEach((key) => progress.record({ type: 'answer', key, correct }));
  const know = (keys: readonly string[]) => {
    for (const wait of [0, 1, 3]) {
      clock.advanceDays(wait);
      answerKeys(keys);
    }
  };
  const masteryOf = (p: LearnerProgress, id: string) => p.snapshot().lessons.get(id)!.mastery;
  return { clock, progress, answerKeys, know, masteryOf };
}

describe('mastery of a lesson', () => {
  it('starts at nothing and grows with each day its questions are right', async () => {
    const { clock, progress, answerKeys, masteryOf } = await fresh();
    expect(masteryOf(progress, first.id)).toBe(0);
    answerKeys(written(first));
    expect(masteryOf(progress, first.id)).toBeCloseTo(1 / 3);
    answerKeys(written(first));
    expect(masteryOf(progress, first.id)).toBeCloseTo(1 / 3);
    clock.advanceDays(1);
    answerKeys(written(first));
    expect(masteryOf(progress, first.id)).toBeCloseTo(2 / 3);
  });
  it('is complete from questions alone only where the passages do not use the lesson', async () => {
    const { progress, know, masteryOf } = await fresh();
    know(written(first));
    know(written(hal));
    expect(masteryOf(progress, first.id)).toBe(1);
    expect(masteryOf(progress, hal.id)).toBe(0.5);
    know(halWords);
    expect(masteryOf(progress, hal.id)).toBe(1);
  });
  it('grows with each new word parsed in a passage, and drops when one is missed', async () => {
    const { clock, progress, answerKeys, masteryOf } = await fresh();
    answerKeys(halWords.slice(0, 1));
    const one = masteryOf(progress, hal.id);
    answerKeys(halWords.slice(1, 2));
    expect(one).toBeGreaterThan(0);
    expect(masteryOf(progress, hal.id)).toBeGreaterThan(one);
    clock.advanceDays(1);
    answerKeys(halWords.slice(1, 2), false);
    expect(masteryOf(progress, hal.id)).toBeCloseTo(one);
  });
  it('does not ask for every word of a common lesson', async () => {
    const { progress, answerKeys, know, masteryOf } = await fresh();
    const keys = [...catalog.drillKeysForLesson('fail')];
    expect(keys.length).toBeGreaterThan(20);
    answerKeys(keys.slice(0, 20));
    const some = masteryOf(progress, 'fail');
    answerKeys(keys.slice(20, 25));
    expect(masteryOf(progress, 'fail')).toBeGreaterThan(some);
    know(keys.slice(0, 20));
    expect(masteryOf(progress, 'fail')).toBe(0.5);
  });
  it('is called mastered only when it is full', async () => {
    const { progress, know } = await fresh();
    progress.record({ type: 'quiz', lessonId: 'hal', share: 1 });
    know(written(hal));
    expect(progress.snapshot().lessons.get('hal')!.status).toBe('done');
    know(halWords);
    expect(progress.snapshot().lessons.get('hal')!.status).toBe('mastered');
  });
  it('is averaged over lessons, and kept for comparison', async () => {
    const { progress, know } = await fresh();
    const before = progress.snapshot();
    know(written(first));
    expect(before.lessons.get('fil-fail')!.mastery).toBe(0);
    expect(progress.snapshot().lessons.get('fil-fail')!.mastery).toBe(1);
    expect(progress.snapshot().overallMastery).toBeCloseTo(1 / lessons.length);
  });
});

it('shows any start as at least 1%, and 100% only when full', () => {
  expect([0, 0.0003, 0.29, 0.999, 1].map(wholePercent)).toEqual([0, 1, 29, 99, 100]);
});
