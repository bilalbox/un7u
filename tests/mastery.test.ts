import { describe, expect, it } from 'vitest';
import { getLesson, lessons } from '../src/content';
import { catalog } from '../src/lib/catalog';
import { createClock, openLearnerProgress, PASS, type LearnerProgress, type ProgressCurriculum } from '../src/lib/progress';
import { appCurriculum } from '../src/lib/progress.svelte';
import { openPracticeSession } from '../src/lib/session';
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
  it('reaches full mastery through lesson-drill sessions across Leitner days', async () => {
    const { clock, progress, know, masteryOf } = await fresh();
    const halIndex = lessons.findIndex((l) => l.id === 'hal');
    for (const lesson of lessons.slice(0, halIndex + 1)) {
      progress.record({ type: 'quiz', lessonId: lesson.id, share: 1 });
    }
    know(written(hal));
    expect(masteryOf(progress, hal.id)).toBe(0.5);
    expect(progress.snapshot().lessons.get(hal.id)!.status).toBe('done');

    const runDrill = async () => {
      let session = await openPracticeSession(
        { kind: 'lesson-drill', lesson: hal },
        { progress, harakat: 'fade', locales: ['ar'], rng: () => 0.3 },
      );
      while (!session.queue.done) {
        session = session.answer(true).advance();
      }
      return session;
    };

    const firstRun = await runDrill();
    expect(firstRun.queue.total).toBe(10);
    expect(masteryOf(progress, hal.id)).toBeGreaterThan(0.5);
    await runDrill();

    for (const wait of [1, 3]) {
      clock.advanceDays(wait);
      await runDrill();
      await runDrill();
    }

    expect(masteryOf(progress, hal.id)).toBe(1);
    expect(progress.snapshot().lessons.get(hal.id)!.status).toBe('mastered');
  });
});

it('shows any start as at least 1%, and 100% only when full', () => {
  expect([0, 0.0003, 0.29, 0.999, 1].map(wholePercent)).toEqual([0, 1, 29, 99, 100]);
});

describe('progression helpers', () => {
  it('preserves highest best score and done status across lower quiz retries', async () => {
    const { progress } = await fresh();

    progress.record({ type: 'quiz', lessonId: 'fil-fail', share: 0.9 });
    expect(progress.snapshot().lessons.get('fil-fail')).toMatchObject({ best: 0.9, done: true });

    progress.record({ type: 'quiz', lessonId: 'fil-fail', share: 0.5 });
    expect(progress.snapshot().lessons.get('fil-fail')).toMatchObject({ best: 0.9, done: true });
  });

  it('tracks currentLesson resume, wrap-around, and completion fallback', async () => {
    const { clock, progress } = await fresh();
    const firstLesson = lessons[0]!;
    const thirdLesson = lessons[2]!;
    const lastLesson = lessons.at(-1)!;

    expect(progress.snapshot().currentLesson.id).toBe(firstLesson.id);

    clock.advanceMs(1000);
    progress.record({ type: 'step', lessonId: thirdLesson.id, step: 1 });
    expect(progress.snapshot().currentLesson.id).toBe(thirdLesson.id);

    clock.advanceMs(1000);
    progress.record({ type: 'quiz', lessonId: lastLesson.id, share: PASS });
    expect(progress.snapshot().currentLesson.id).toBe(firstLesson.id);

    for (const lesson of lessons) {
      clock.advanceMs(1000);
      progress.record({ type: 'quiz', lessonId: lesson.id, share: 1 });
    }
    expect(progress.snapshot().currentLesson.id).toBe(firstLesson.id);
  });

  it('ranks nextUnlock by smallest missing-lesson set and earliest max lesson index', async () => {
    const { progress } = await fresh();

    const initialUnlock = progress.snapshot().nextUnlock;
    expect(initialUnlock).not.toBeNull();
    expect(initialUnlock!.lessons).toHaveLength(1);
    expect(initialUnlock!.words).toBeGreaterThan(0);

    for (const lesson of initialUnlock!.lessons) {
      progress.record({ type: 'quiz', lessonId: lesson.id, share: 1 });
    }

    const next = progress.snapshot().nextUnlock;
    expect(next).not.toBeNull();
    expect(next!.lessons.map((l) => l.id)).not.toEqual(initialUnlock!.lessons.map((l) => l.id));

    for (const lesson of lessons) {
      progress.record({ type: 'quiz', lessonId: lesson.id, share: 1 });
    }
    expect(progress.snapshot().nextUnlock).toBeNull();

    // Verify smallest-set and earliest-max-index tie-breaking directly.
    const l0 = lessons[0]!;
    const l1 = lessons[1]!;
    const l2 = lessons[2]!;
    const customCurriculum: ProgressCurriculum = {
      lessons: [l0, l1, l2],
      drills: {
        quran: [
          {
            id: 'p1',
            source: 's1',
            words: [
              { text: 'w0', irab: 'i0', role: 'فاعل', needs: [l0.id, l1.id] },
              { text: 'w1', irab: 'i1', role: 'فاعل', needs: [l2.id] },
              { text: 'w2', irab: 'i2', role: 'فاعل', needs: [l1.id] },
            ],
          },
        ],
        hadith: [],
        hikam: [],
      },
      askedIn: new Map(),
      authoredKeys: () => [],
      drillKeysForLesson: () => [],
      drillKey: (passageId, wordIndex) => `${passageId}/${wordIndex}`,
      isActiveKey: () => true,
    };
    const custom = await openLearnerProgress({ curriculum: customCurriculum });
    expect(custom.snapshot().nextUnlock?.lessons.map((l) => l.id)).toEqual([l1.id]);

    custom.record({ type: 'quiz', lessonId: l1.id, share: 1 });
    expect(custom.snapshot().nextUnlock?.lessons.map((l) => l.id)).toEqual([l0.id]);

    custom.record({ type: 'quiz', lessonId: l0.id, share: 1 });
    expect(custom.snapshot().nextUnlock?.lessons.map((l) => l.id)).toEqual([l2.id]);

    custom.record({ type: 'quiz', lessonId: l2.id, share: 1 });
    expect(custom.snapshot().nextUnlock).toBeNull();
  });
});
