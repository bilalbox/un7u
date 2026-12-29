import { describe, expect, it, vi } from 'vitest';
import { createContentLoader, loadExplanation } from '../src/content';
import { appCurriculum } from '../src/lib/curriculum';
import { openLearnerProgress } from '../src/lib/progress';
import { createAttempt } from '../src/lib/question';
import {
  buildLessonDrill,
  createWarmUpSession,
  openLessonDrillCount,
  openPracticeSession,
} from '../src/lib/session';
import { isKnown, vocabulary } from '../src/lib/words';
import { wholePercent } from '../src/ui';

const { catalog } = appCurriculum;
import { createRetryQueue } from '../src/lib/retry-queue';

describe('RetryQueue state machine', () => {
  it('tracks solved count, first-try score, and re-queues misses including repeated misses', () => {
    let q = createRetryQueue(['a', 'b']);
    expect(q).toMatchObject({ total: 2, at: 0, current: 'a', solved: 0, firstTry: 0, isRetry: false, done: false });

    // Miss 'a': appended to end, solved stays 0
    q = q.record(false);
    expect(q).toMatchObject({ solved: 0, firstTry: 0, answered: true, lastCorrect: false });
    expect(q.queue).toEqual(['a', 'b', 'a']);

    // Advance to 'b' and answer right
    q = q.advance();
    expect(q).toMatchObject({ at: 1, current: 'b', solved: 0, isRetry: false });
    q = q.record(true);
    expect(q).toMatchObject({ solved: 1, firstTry: 1 });

    // Advance to retry of 'a', miss again -> appended again, firstTry unchanged
    q = q.advance();
    expect(q).toMatchObject({ at: 2, current: 'a', isRetry: true, solved: 1 });
    q = q.record(false);
    expect(q).toMatchObject({ solved: 1, firstTry: 1 });
    expect(q.queue).toEqual(['a', 'b', 'a', 'a']);

    // Advance to final retry of 'a', answer right -> solved reaches 2, firstTry stays 1
    q = q.advance().record(true);
    expect(q).toMatchObject({ solved: 2, firstTry: 1, isLast: true });
    q = q.advance();
    expect(q.done).toBe(true);
  });
});

describe('PracticeSession lifecycle & cached localization', () => {
  it('records first-try answers, skips retries, saves quiz on completion, computes mastery growth, and calls onStep', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const onStep = vi.fn();
    const lesson = appCurriculum.getLesson('fil-fail')!;
    let session = await openPracticeSession(
      { kind: 'lesson', lesson },
      { progress, harakat: 'fade', locales: ['ar'], onStep },
    );

    expect(session.queue.total).toBeGreaterThan(5);
    // Miss first question, answer all remaining right (including retry)
    session = session.answer(false).advance();
    while (!session.queue.done) {
      session = session.answer(true).advance();
    }

    expect(onStep).toHaveBeenCalledTimes(session.queue.queue.length);
    expect(session.queue.firstTry).toBe(session.queue.total - 1);
    expect(session.passed).toBe(true);
    expect(progress.snapshot().lessons.get('fil-fail')?.best).toBeCloseTo(session.share);
    const gains = session.masteryGrowth(wholePercent, 4);
    expect(gains[0]?.lesson.id).toBe('fil-fail');
    expect(gains[0]!.to).toBeGreaterThan(gains[0]!.from);
    expect(session.presentation.doneKey).toBe('passed');
    expect(session.presentation.endActions[0]).toMatchObject({ kind: 'next-lesson', primary: true });
  });

  it('returns the exact same step-content Promise across answer() transitions and evicts rejections for retries', async () => {
    let calls = 0;
    const flakyLoader = createContentLoader({
      async fetchExplanation(id, locale) {
        calls++;
        if (calls === 1) throw new Error('offline');
        return loadExplanation(id, locale);
      },
      async fetchDrillTranslations() {
        return undefined;
      },
    });

    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const lesson = appCurriculum.getLesson('fil-fail')!;
    const session = await openPracticeSession(
      { kind: 'lesson', lesson },
      { progress, harakat: 'fade', locales: ['ar', 'en'], content: flakyLoader },
    );

    // First load fails and evicts itself so retry succeeds
    await expect(session.loadStepContent(['ar', 'en'])).rejects.toThrow('offline');
    const p1 = session.loadStepContent(['ar', 'en']);
    const step = await p1;
    expect(step.explanations.ar).toBeDefined();
    expect(step.explanations.en).toBeDefined();

    // Immutable answer() returns the exact same Promise reference (no <Question> remount)
    const afterAnswer = session.answer(true);
    const p2 = afterAnswer.loadStepContent(['ar', 'en']);
    expect(p2).toBe(p1);

    // localizeAnswer projects the attempt into the active locale without re-fetching
    const item = session.queue.current!;
    const attempt = createAttempt(item, { rng: () => 0.2 });
    if (attempt.kind === 'choice') {
      const answered = attempt.pick(0);
      const loc = afterAnswer.localizeAnswer(answered, step, 'en');
      expect(loc?.result).toBeDefined();
      expect(loc?.whyLocale).toBe('en');
    }
  });

  it('reproduces search-filtered #practice?q=... and #try-found?q=... sessions with typed backRoutes', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    progress.record({ type: 'step', lessonId: 'hal', step: 1 });

    const practice = await openPracticeSession(
      { kind: 'practice', query: 'حال' },
      { progress, harakat: 'fade', locales: ['ar', 'en'] },
    );
    expect(practice.queue.total).toBeGreaterThan(0);
    expect(practice.queue.queue.every((i) => i.lesson?.id === 'hal')).toBe(true);
    expect(practice.backRoute).toEqual({ name: 'examples', query: 'حال' });

    const free = await openPracticeSession(
      { kind: 'free', from: 'found', query: 'الله' },
      { progress, harakat: 'fade', locales: ['ar'] },
    );
    expect(free.queue.total).toBeGreaterThan(0);
    expect(free.passages.length).toBeGreaterThan(0);
    expect(free.backRoute).toEqual({ name: 'examples', query: 'الله' });
  });
});

describe('lesson-targeted i\'rab drill', () => {
  it('enforces the strict prerequisite gate and caps at 4 words per passage and 10 items total', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const hal = appCurriculum.getLesson('hal')!;

    expect(openLessonDrillCount(hal, progress)).toBe(0);
    expect(buildLessonDrill(hal, { progress, harakat: 'fade' })).toEqual([]);

    progress.record({ type: 'quiz', lessonId: 'nasb-fatha', share: 1 });
    progress.record({ type: 'quiz', lessonId: 'hal', share: 1 });

    expect(openLessonDrillCount(hal, progress)).toBeGreaterThanOrEqual(10);
    const session = await openPracticeSession(
      { kind: 'lesson-drill', lesson: hal },
      { progress, harakat: 'fade', locales: ['ar'], rng: () => 0.3 },
    );

    expect(session.queue.total).toBe(10);
    expect(session.backRoute).toEqual({ name: 'lesson', id: 'hal' });
    const perPassage = new Map<string, number>();
    for (const item of session.queue.queue) {
      expect(item.key.startsWith('drill/')).toBe(true);
      expect(item.early).toBeUndefined();
      const wordIndex = Number(item.key.split('/')[2]);
      expect(item.passage?.words[wordIndex]?.needs).toContain('hal');
      const pid = item.passage!.id;
      perPassage.set(pid, (perPassage.get(pid) ?? 0) + 1);
    }
    for (const count of perPassage.values()) {
      expect(count).toBeLessThanOrEqual(4);
    }
  });

  it('caps small-pool lessons naturally without padding', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const tamyiz = appCurriculum.getLesson('tamyiz')!;
    progress.record({ type: 'quiz', lessonId: 'nasb-fatha', share: 1 });
    progress.record({ type: 'quiz', lessonId: 'tamyiz', share: 1 });

    expect(openLessonDrillCount(tamyiz, progress)).toBe(6);
    const items = buildLessonDrill(tamyiz, { progress, harakat: 'fade', rng: () => 0.2 });
    expect(items).toHaveLength(6);
    expect(items.every((item) => item.key.startsWith('drill/'))).toBe(true);
  });

  it('keeps Unit 2-3 lessons locked until their syntactic-role lessons are passed', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const jazm = appCurriculum.getLesson('jazm')!;
    progress.record({ type: 'quiz', lessonId: 'jazm', share: 1 });

    expect(openLessonDrillCount(jazm, progress)).toBe(0);
    expect(buildLessonDrill(jazm, { progress, harakat: 'fade' })).toEqual([]);

    progress.record({ type: 'quiz', lessonId: 'jawazim', share: 1 });
    expect(openLessonDrillCount(jazm, progress)).toBeGreaterThan(10);
    expect(buildLessonDrill(jazm, { progress, harakat: 'fade', rng: () => 0.4 })).toHaveLength(10);
  });

  it('places passages with due (missed) words ahead of unseen words', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const hal = appCurriculum.getLesson('hal')!;
    progress.record({ type: 'quiz', lessonId: 'nasb-fatha', share: 1 });
    progress.record({ type: 'quiz', lessonId: 'hal', share: 1 });

    const baseline = buildLessonDrill(hal, { progress, harakat: 'fade', rng: () => 0.5 });
    const target = baseline.at(-1)!;
    expect(target.passage!.id).not.toBe(baseline[0]!.passage!.id);

    // Mark that word missed (due <= now, rank = 0) and rebuild with the same RNG
    progress.record({ type: 'answer', key: target.key, correct: false });
    const prioritized = buildLessonDrill(hal, { progress, harakat: 'fade', rng: () => 0.5 });
    expect(prioritized[0]!.passage!.id).toBe(target.passage!.id);
    expect(catalog.drillKeysForLesson('hal')).toContain(target.key);
  });
});

describe('WarmUpSession', () => {
  it('yields ready choice items, records first-try word results only, and invokes onStep on advance', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const onStep = vi.fn();
    const pair = vocabulary.slice(0, 2);
    let session = createWarmUpSession(pair, { progress, locale: 'en', onStep, rng: () => 0.1 });

    const first = session.queue.current!;
    expect(first.item.question.type).toBe('choice');
    expect(first.item.question.correct).toBe(first.word.meaning.en);

    session = session.answer(false).advance();
    expect(progress.snapshot().words.get(first.word.id)).toBe('missed');
    expect(onStep).toHaveBeenCalledTimes(1);

    const second = session.queue.current!;
    session = session.answer(true).advance();
    expect(progress.snapshot().words.get(second.word.id)).toBe('known');

    // Retry of first word answered right does NOT overwrite 'missed' -> 'known'
    expect(session.queue.current!.word.id).toBe(first.word.id);
    expect(session.queue.isRetry).toBe(true);
    session = session.answer(true);
    expect(progress.snapshot().words.get(first.word.id)).toBe('missed');
  });

  it('promotes missed words to known and demotes known words to missed on first try, updating isKnown', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const lesson = appCurriculum.getLesson('fil-fail')!;
    const word = vocabulary.find((w) => w.lesson === lesson.id)!;

    progress.record({ type: 'word', wordId: word.id, correct: false });
    expect(isKnown(lesson, word.text, progress.snapshot().words)).toBe(false);

    let session = createWarmUpSession([word], { progress, locale: 'en', onStep: vi.fn(), rng: () => 0.1 });
    session = session.answer(true);
    expect(progress.snapshot().words.get(word.id)).toBe('known');
    expect(isKnown(lesson, word.text, progress.snapshot().words)).toBe(true);

    session = createWarmUpSession([word], { progress, locale: 'en', onStep: vi.fn(), rng: () => 0.1 });
    session = session.answer(false);
    expect(progress.snapshot().words.get(word.id)).toBe('missed');
    expect(isKnown(lesson, word.text, progress.snapshot().words)).toBe(false);
  });
});
