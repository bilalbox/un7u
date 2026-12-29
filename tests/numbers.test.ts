import { describe, expect, it } from 'vitest';
import { appCurriculum } from '../src/lib/curriculum';
import { createLessonStudy } from '../src/lib/lesson';
import {
  NUMBER_DRILLS,
  NUMBER_NOUNS,
  NUMBERS_LESSON_ID,
  composeNumber,
  createNumberAuditAttempt,
  createNumberBuildAttempt,
  createNumberSession,
  numberDrillOverview,
  numberKey,
} from '../src/lib/numbers';
import { createClock, openLearnerProgress } from '../src/lib/progress';
import { createMemoryStorage } from '../src/lib/storage';
import { loadExplanation } from '../src/content';

const noun = (id: string) => NUMBER_NOUNS.find((n) => n.id === id)!;
const fixedRng = () => 0.1;

describe('composeNumber grammar accuracy', () => {
  it.each([
    ['1 cat nasb', { value: 1, noun: noun('cat'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ قِطَّةً وَاحِدَةً'],
    ['2 books raf', { value: 2, noun: noun('book'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ كِتَابَانِ اثْنَانِ'],
    ['3 cats raf', { value: 3, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثُ قِطَطٍ'],
    ['3 days trap raf', { value: 3, noun: noun('day'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثَةُ أَيَّامٍ'],
    ['3 pounds trap raf', { value: 3, noun: noun('pound'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثَةُ جُنَيْهَاتٍ'],
    ['8 nights trap khafd', { value: 8, noun: noun('night'), state: 'khafd', mode: 'cardinal', order: 'descending' }, 'فِي ثَمَانِي لَيَالٍ'],
    ['10 books nasb', { value: 10, noun: noun('book'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ عَشَرَةَ كُتُبٍ'],
    ['10 cats raf', { value: 10, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ عَشْرُ قِطَطٍ'],
    ['12 cats raf', { value: 12, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ اثْنَتَا عَشْرَةَ قِطَّةً'],
    ['12 books nasb', { value: 12, noun: noun('book'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ اثْنَيْ عَشَرَ كِتَابًا'],
    ['17 books nasb', { value: 17, noun: noun('book'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ سَبْعَةَ عَشَرَ كِتَابًا'],
    ['28 cats raf', { value: 28, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَمَانٍ وَعِشْرُونَ قِطَّةً'],
    ['28 cats nasb', { value: 28, noun: noun('cat'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ ثَمَانِيًا وَعِشْرِينَ قِطَّةً'],
    ['300 dirhams raf', { value: 300, noun: noun('dirham'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثُمِئَةِ دِرْهَمٍ'],
    ['1001 cats raf', { value: 1001, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ أَلْفُ قِطَّةٍ وَقِطَّةٌ وَاحِدَةٌ'],
    ['1002 cats nasb', { value: 1002, noun: noun('cat'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ أَلْفَ قِطَّةٍ وَقِطَّتَيْنِ'],
    ['1417 cats descending', { value: 1417, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ أَلْفٌ وَأَرْبَعُمِئَةٍ وَسَبْعَ عَشْرَةَ قِطَّةً'],
    ['1417 cats ascending', { value: 1417, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'ascending' }, 'هُنَاكَ سَبْعَ عَشْرَةَ وَأَرْبَعُمِئَةٍ وَأَلْفُ قِطَّةٍ'],
    ['year 1417 sana', { value: 1417, noun: noun('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' }, 'فِي سَنَةِ أَلْفٍ وَأَرْبَعِمِئَةٍ وَسَبْعَ عَشْرَةَ'],
    ['year 1417 aam', { value: 1417, noun: noun('book'), state: 'khafd', mode: 'year-aam', order: 'descending' }, 'فِي عَامِ أَلْفٍ وَأَرْبَعِمِئَةٍ وَسَبْعَةَ عَشَرَ'],
    ['year 2026 sana', { value: 2026, noun: noun('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' }, 'فِي سَنَةِ أَلْفَيْنِ وَسِتٍّ وَعِشْرِينَ'],
    ['year 2026 aam', { value: 2026, noun: noun('book'), state: 'khafd', mode: 'year-aam', order: 'descending' }, 'فِي عَامِ أَلْفَيْنِ وَسِتَّةٍ وَعِشْرِينَ'],
    ['1st cat raf', { value: 1, noun: noun('cat'), state: 'raf', mode: 'ordinal', order: 'descending' }, 'هٰذِهِ القِطَّةُ الأُولَى'],
    ['17th book raf', { value: 17, noun: noun('book'), state: 'raf', mode: 'ordinal', order: 'descending' }, 'هٰذَا الكِتَابُ السَّابِعَ عَشَرَ'],
    ['22nd book khafd', { value: 22, noun: noun('book'), state: 'khafd', mode: 'ordinal', order: 'descending' }, 'فِي الكِتَابِ الثَّانِي وَالعِشْرِينَ'],
  ] as const)('composes %s accurately without Basran جر', (_, spec, expected) => {
    const out = composeNumber(spec);
    expect(out.fullText).toBe(expected);
    for (const tok of out.tokens) {
      expect(tok.irab).not.toContain('جر');
    }
  });
});

describe('NUMBER_DRILLS and attempt state machines', () => {
  it('has unique stable preset IDs and valid build/audit attempts', () => {
    expect(new Set(NUMBER_DRILLS.map((p) => p.id)).size).toBe(NUMBER_DRILLS.length);
    for (const [i, preset] of NUMBER_DRILLS.entries()) {
      const b = createNumberBuildAttempt(preset, i);
      expect(b.choices.length).toBeGreaterThanOrEqual(2);
      const a = createNumberAuditAttempt(preset, i);
      if (a.errorCount === 1) {
        expect(a.tokens.filter((t) => t.wrong)).toHaveLength(1);
      } else {
        expect(a.tokens.some((t) => t.wrong)).toBe(false);
      }
    }
  });

  it('tracks soft-bounce misses and inspect toggles in NumberBuildAttempt', () => {
    const preset = NUMBER_DRILLS.find((p) => p.id === 'p17')!; // 1417 cats desc
    let a = createNumberBuildAttempt(preset, 0);
    const wrong = a.choices.find((c) => c !== a.composed.tokens[a.slotPos]!.text)!;
    const miss = a.pick(wrong);
    expect(miss.hit).toBe(false);
    expect(miss.next.missed).toBe(true);
    a = miss.next;

    while (!a.finished) {
      a = a.pick(a.composed.tokens[a.slotPos]!.text).next;
    }
    expect(a.finished).toBe(true);
    expect(a.missed).toBe(true);
    expect(a.inspect(0).inspectIndex).toBe(0);
    expect(a.inspect(0).inspect(0).inspectIndex).toBe(-1);
  });

  it('handles mutated hits and clean auto-advance in NumberAuditAttempt', () => {
    const preset = NUMBER_DRILLS.find((p) => p.id === 'p03')!; // 3 cats
    let a = createNumberAuditAttempt(preset, 0); // mutated
    expect(a.errorCount).toBe(1);
    const badAll = a.tapAllRight();
    expect(badAll.hit).toBe(false);
    expect(badAll.next.wrongAllRight).toBe(true);
    a = badAll.next;
    const wrongIdx = a.tokens.findIndex((t) => t.wrong);
    const hit = a.tapToken(wrongIdx);
    expect(hit.hit).toBe(true);
    expect(hit.next.resolved).toBe(true);
    expect(hit.next.missed).toBe(true);

    const clean = createNumberAuditAttempt(preset, 2); // clean (2 % 4 === 2)
    expect(clean.errorCount).toBe(0);
    const ok = clean.tapAllRight();
    expect(ok.hit).toBe(true);
    expect(ok.autoAdvance).toBe(true);
  });
});

describe('createNumberSession & adad lesson composer step', () => {
  const solveClean = (attempt: ReturnType<typeof createNumberBuildAttempt> | ReturnType<typeof createNumberAuditAttempt>) => {
    if (attempt.kind === 'build') {
      let cur = attempt;
      while (!cur.finished) cur = cur.pick(cur.composed.tokens[cur.slotPos]!.text).next;
      return cur;
    }
    if (attempt.errorCount === 0) return attempt.tapAllRight().next;
    const idx = attempt.tokens.findIndex((t) => t.wrong);
    return attempt.tapToken(idx).next;
  };

  it('alternates build and audit items, passes adad quiz, unlocks #drill-numbers, and keeps free mode safe', async () => {
    const clock = createClock(Date.UTC(2026, 0, 1));
    const progress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
      clock: clock.now,
    });

    expect(numberDrillOverview(progress).unlocked).toBe(false);

    // Free mode records zero progress.
    let free = createNumberSession({ mode: 'free', progress, rng: fixedRng });
    expect(free.queue.queue.map((e) => e.kind)).toEqual([
      'build', 'audit', 'build', 'audit', 'build', 'audit', 'build', 'audit', 'build', 'audit',
    ]);
    free = free.commitAttempt(solveClean(free.currentAttempt!)).advance();
    expect(progress.question(numberKey(NUMBER_DRILLS[0]!.id)).seen).toBe(0);

    // Quiz mode passes adad and unlocks #drill-numbers.
    let quiz = createNumberSession({ mode: 'quiz', progress, rng: fixedRng });
    while (!quiz.queue.done) {
      quiz = quiz.commitAttempt(solveClean(quiz.currentAttempt!)).advance();
    }
    expect(quiz.passed).toBe(true);
    expect(numberDrillOverview(progress).unlocked).toBe(true);
    expect(numberDrillOverview(progress).answered).toBeGreaterThan(0);
    expect(progress.snapshot().lessons.get(NUMBERS_LESSON_ID)?.done).toBe(true);
  });

  it('includes the interactive composer step right before summary in the adad lesson', async () => {
    const progress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
    });
    const lesson = appCurriculum.getLesson(NUMBERS_LESSON_ID)!;
    const explained = await loadExplanation(NUMBERS_LESSON_ID, 'en');
    const study = createLessonStudy(lesson, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: false,
    });
    const intro = study.view(explained, 'khafd');
    const composerAt = intro.total - 2;
    let cur = study;
    while (cur.step < composerAt) cur = cur.next(intro.total);
    expect(cur.view(explained, 'khafd').current.kind).toBe('composer');
    expect(cur.next(intro.total).view(explained, 'khafd').current.kind).toBe('summary');
  });
});
