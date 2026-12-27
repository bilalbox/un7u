import { describe, expect, it, vi } from 'vitest';
import { getLesson } from '../src/content';
import { openLearnerProgress } from '../src/lib/progress';
import { appCurriculum } from '../src/lib/progress.svelte';
import { examplesPath, parseHash, practicePath, tryFoundPath } from '../src/lib/router.svelte';
import { createRetryQueue, createWarmUpSession, openPracticeSession } from '../src/lib/session';
import { isKnown, vocabulary } from '../src/lib/words';
import { wholePercent } from '../src/ui';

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

describe('PracticeSession lifecycle', () => {
  it('records first-try answers, skips retries, saves quiz on completion, computes mastery growth, and calls onStep', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const onStep = vi.fn();
    const lesson = getLesson('fil-fail')!;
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
  });

  it('reproduces search-filtered #practice?q=... and #try-found?q=... sessions cleanly without a global side-channel', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    progress.record({ type: 'step', lessonId: 'hal', step: 1 });

    const practice = await openPracticeSession(
      { kind: 'practice', query: 'حال' },
      { progress, harakat: 'fade', locales: ['ar', 'en'] },
    );
    expect(practice.queue.total).toBeGreaterThan(0);
    expect(practice.queue.queue.every((i) => i.lesson?.id === 'hal')).toBe(true);
    expect(practice.backPath).toBe(`examples?q=${encodeURIComponent('حال')}`);

    const free = await openPracticeSession(
      { kind: 'free', from: 'found', query: 'الله' },
      { progress, harakat: 'fade', locales: ['ar'] },
    );
    expect(free.queue.total).toBeGreaterThan(0);
    expect(free.passages.length).toBeGreaterThan(0);
    expect(free.backPath).toBe(`examples?q=${encodeURIComponent('الله')}`);
  });
});

describe('WarmUpSession', () => {
  it('records first-try word results only and invokes onStep on advance', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const onStep = vi.fn();
    const pair = vocabulary.slice(0, 2);
    let session = createWarmUpSession(pair, { progress, onStep, rng: () => 0.1 });

    const first = session.queue.current!;
    session = session.answer(false).advance();
    expect(progress.snapshot().words.get(first.id)).toBe('missed');
    expect(onStep).toHaveBeenCalledTimes(1);

    const second = session.queue.current!;
    session = session.answer(true).advance();
    expect(progress.snapshot().words.get(second.id)).toBe('known');

    // Retry of first word answered right does NOT overwrite 'missed' -> 'known'
    expect(session.queue.current!.id).toBe(first.id);
    expect(session.queue.isRetry).toBe(true);
    session = session.answer(true);
    expect(progress.snapshot().words.get(first.id)).toBe('missed');
  });

  it('promotes missed words to known and demotes known words to missed on first try, updating isKnown', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const lesson = getLesson('fil-fail')!;
    const word = vocabulary.find((w) => w.lesson === lesson.id)!;

    progress.record({ type: 'word', wordId: word.id, correct: false });
    expect(isKnown(lesson, word.text, progress.snapshot().words)).toBe(false);

    let session = createWarmUpSession([word], { progress, onStep: vi.fn(), rng: () => 0.1 });
    session = session.answer(true);
    expect(progress.snapshot().words.get(word.id)).toBe('known');
    expect(isKnown(lesson, word.text, progress.snapshot().words)).toBe(true);

    session = createWarmUpSession([word], { progress, onStep: vi.fn(), rng: () => 0.1 });
    session = session.answer(false);
    expect(progress.snapshot().words.get(word.id)).toBe('missed');
    expect(isKnown(lesson, word.text, progress.snapshot().words)).toBe(false);
  });
});

describe('hash route parsing with query', () => {
  it('round-trips examples, practice, and try-found search queries', () => {
    expect(parseHash(`#${examplesPath('حال')}`)).toEqual({ name: 'examples', query: 'حال' });
    expect(parseHash(`#${practicePath('فاعل')}`)).toEqual({ name: 'practice', query: 'فاعل' });
    expect(parseHash(`#${tryFoundPath('الله')}`)).toEqual({ name: 'try', from: 'found', query: 'الله' });
    expect(parseHash('#practice')).toEqual({ name: 'practice', query: '' });
    expect(parseHash('#try-quran')).toEqual({ name: 'try', from: 'quran', query: '' });
  });

  it('round-trips #words and #words-review routes', () => {
    expect(parseHash('#words')).toEqual({ name: 'words' });
    expect(parseHash('#words-review')).toEqual({ name: 'words-review' });
  });
});
