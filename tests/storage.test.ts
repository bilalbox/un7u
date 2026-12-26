import { describe, expect, it } from 'vitest';
import { createClock, openLearnerProgress } from '../src/lib/progress';
import { appCurriculum } from '../src/lib/progress.svelte';
import { createMemoryStorage } from '../src/lib/storage';

describe('Storage seam & Learner Progress durability', () => {
  it('hydrates and persists across sessions through the In-Memory Adapter', async () => {
    const storage = createMemoryStorage();
    const clock = createClock(new Date(2026, 0, 1, 10));
    const s1 = await openLearnerProgress({ storage, curriculum: appCurriculum, clock: clock.now });

    s1.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    s1.record({ type: 'quiz', lessonId: 'fil-fail', share: 0.9 });
    s1.record({ type: 'word', wordId: 'talib', correct: true });
    s1.record({ type: 'hint', hint: 'help-exists' });
    await s1.flush();

    // New LearnerProgress instance hydrating from the same Storage adapter sees everything.
    const s2 = await openLearnerProgress({ storage, curriculum: appCurriculum, clock: clock.now });
    expect(s2.question('fil-fail/q3')).toMatchObject({ box: 1, fade: 1, rank: 2 });
    expect(s2.snapshot().lessons.get('fil-fail')?.best).toBe(0.9);
    expect(s2.snapshot().words.get('talib')).toBe('known');
    expect(s2.snapshot().hints.has('help-exists')).toBe(true);
  });

  it('clears all 4 Learner Progress buckets on reset without touching Display Context settings', async () => {
    const storage = createMemoryStorage({
      settings: { version: 2, locale: 'ar', localeChosen: true, help: 'id' },
    });
    const progress = await openLearnerProgress({ storage, curriculum: appCurriculum });
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    progress.record({ type: 'quiz', lessonId: 'fil-fail', share: 1 });
    progress.record({ type: 'word', wordId: 'talib', correct: true });
    progress.record({ type: 'hint', hint: 'choice' });
    await progress.flush();

    await progress.reset();
    expect(progress.snapshot().words.size).toBe(0);
    expect(progress.snapshot().hints.size).toBe(0);
    expect(progress.snapshot().lessons.get('fil-fail')?.status).toBe('new');
    expect(storage.peek().questions).toEqual([]);
    expect(storage.peek().lessons).toEqual([]);
    expect(storage.peek().words).toEqual({});
    expect(storage.peek().hints).toEqual([]);
    expect(storage.peek().settings).toMatchObject({ help: 'id' });
  });

  it('leaves memory and storage untouched if backup import fails at the storage seam', async () => {
    const storage = createMemoryStorage({
      lessons: [{ key: 'fil-fail', best: 0.9, step: 0, updated: 1 }],
      words: { talib: 'known' },
      hints: ['choice'],
    });
    const errors: unknown[] = [];
    const progress = await openLearnerProgress({
      storage,
      curriculum: appCurriculum,
      onWriteError: (e) => errors.push(e),
    });

    storage.failNext('replace', new Error('QuotaExceededError'));
    const ok = await progress.importBackup(
      JSON.stringify({ app: 'nahw', version: 1, questions: [], lessons: [], words: {}, hints: [] }),
    );

    expect(ok).toBe(false);
    expect(errors).toHaveLength(1);
    expect(progress.snapshot().lessons.get('fil-fail')?.best).toBe(0.9);
    expect(progress.snapshot().words.get('talib')).toBe('known');
    expect(progress.snapshot().hints.has('choice')).toBe(true);
    expect(storage.peek().words).toEqual({ talib: 'known' });
    expect(progress.durable).toBe(true);
  });

  it('degrades gracefully to memory-only on incremental write failure without dropping session answers', async () => {
    const storage = createMemoryStorage();
    const errors: unknown[] = [];
    const progress = await openLearnerProgress({
      storage,
      curriculum: appCurriculum,
      onWriteError: (e) => errors.push(e),
    });

    storage.failNext('put', new Error('QuotaExceededError'));
    progress.record({ type: 'answer', key: 'fil-fail/q3', correct: true });
    await progress.flush();

    expect(progress.durable).toBe(false);
    expect(errors).toHaveLength(1);
    expect(progress.question('fil-fail/q3').box).toBe(1);
  });
});
