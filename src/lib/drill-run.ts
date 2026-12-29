/**
 * Runs a drill whose items are answered in place (plain TypeScript, immutable): Formula
 * Tape, Spot Error and the number drills. A drill says what to ask, how to start an attempt
 * and what an answer records; the order, retries, scoring once and restarting are here.
 */
import { createRetryQueue, type RetryQueue } from './retry-queue';

export interface DrillPlan<Entry, Attempt> {
  /** What to ask; called again for each restart. */
  readonly entries: () => readonly Entry[];
  readonly start: (entry: Entry) => Attempt;
  /** Records a finished attempt, and says whether its entry is done with; if not, it comes back at the end. */
  readonly finish: (attempt: Attempt, isRetry: boolean) => boolean;
  readonly onStep?: () => void;
}

export interface DrillRun<Entry, Attempt> {
  readonly queue: RetryQueue<Entry>;
  readonly attempt: Attempt | null;
  /** The attempts committed so far, in order. */
  readonly finished: readonly Attempt[];
  /** Takes the finished attempt of the current entry; a second one for the same entry changes nothing. */
  commit(attempt: Attempt): DrillRun<Entry, Attempt>;
  advance(): DrillRun<Entry, Attempt>;
  restart(): DrillRun<Entry, Attempt>;
}

function makeRun<Entry, Attempt>(
  plan: DrillPlan<Entry, Attempt>,
  queue: RetryQueue<Entry>,
  finished: readonly Attempt[],
  attempt: Attempt | null = queue.current === undefined ? null : plan.start(queue.current),
): DrillRun<Entry, Attempt> {
  const self: DrillRun<Entry, Attempt> = {
    queue,
    attempt,
    finished,
    commit(done) {
      if (queue.answered || queue.done) return self;
      return makeRun(plan, queue.record(plan.finish(done, queue.isRetry)), [...finished, done], done);
    },
    advance() {
      if (queue.done) return self;
      plan.onStep?.();
      return makeRun(plan, queue.advance(), finished);
    },
    restart() {
      plan.onStep?.();
      return startDrill(plan);
    },
  };
  return self;
}

export const startDrill = <Entry, Attempt>(plan: DrillPlan<Entry, Attempt>): DrillRun<Entry, Attempt> =>
  makeRun(plan, createRetryQueue(plan.entries()), []);
