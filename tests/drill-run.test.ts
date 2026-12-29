import { describe, expect, it } from 'vitest';
import { startDrill } from '../src/lib/drill-run';
import { startHunt } from '../src/lib/spot-error';

describe('startDrill', () => {
  const plan = (log: string[] = []) => ({
    entries: () => {
      log.push('entries');
      return ['a', 'b'];
    },
    start: (entry: string) => ({ entry, right: false }),
    finish: (attempt: { entry: string; right: boolean }, isRetry: boolean) => {
      log.push(`${attempt.entry}${attempt.right ? '+' : '-'}${isRetry ? ' again' : ''}`);
      return attempt.right;
    },
    onStep: () => log.push('step'),
  });

  it('brings back what is missed, and takes one answer for each entry', () => {
    const log: string[] = [];
    let run = startDrill(plan(log));
    run = run.commit({ entry: 'a', right: false });
    expect(run.commit({ entry: 'a', right: true })).toBe(run);
    run = run.advance().commit({ entry: 'b', right: true }).advance();
    expect(run.attempt).toEqual({ entry: 'a', right: false });
    run = run.commit({ entry: 'a', right: true }).advance();
    expect(run.queue.done).toBe(true);
    expect(run.attempt).toBeNull();
    expect(run.advance()).toBe(run);
    expect(run.finished.map((a) => a.right)).toEqual([false, true, true]);
    expect(log).toEqual(['entries', 'a-', 'step', 'b+', 'step', 'a+ again', 'step']);
  });

  it('starts over with new entries', () => {
    const log: string[] = [];
    const run = startDrill(plan(log)).commit({ entry: 'a', right: true }).restart();
    expect(run.finished).toEqual([]);
    expect(run.queue.at).toBe(0);
    expect(log.filter((l) => l === 'entries')).toHaveLength(2);
  });
});

describe('startHunt', () => {
  it('ends on the error, and remembers a miss before it', () => {
    const missed = startHunt(true).tap(false);
    expect(missed).toMatchObject({ hit: false, next: { missed: true, resolved: false } });
    const found = missed.next.tap(true);
    expect(found).toMatchObject({ hit: true, next: { missed: true, resolved: true, wrongAllRight: false } });
    expect(found.next.tap(false).next).toBe(found.next);
  });

  it('takes "all correct" only when there is no error', () => {
    expect(startHunt(false).tapAllRight()).toMatchObject({ hit: true, next: { resolved: true, missed: false } });
    expect(startHunt(true).tapAllRight()).toMatchObject({ hit: false, next: { resolved: false, missed: true, wrongAllRight: true } });
  });
});
