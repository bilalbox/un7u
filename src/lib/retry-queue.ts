/**
 * The queue behind Practice Session, Warm-Up and the drills (plain TypeScript, immutable):
 * what is missed comes back at the end until it is right, and only first tries are scored.
 */

export interface RetryQueue<T> {
  readonly queue: readonly T[];
  readonly total: number;
  readonly at: number;
  readonly current: T | undefined;
  readonly firstTry: number;
  readonly answered: boolean;
  readonly lastCorrect: boolean | null;
  readonly isRetry: boolean;
  readonly solved: number;
  readonly done: boolean;
  readonly isLast: boolean;
  record(correct: boolean): RetryQueue<T>;
  advance(): RetryQueue<T>;
}

function makeRetryQueue<T>(
  queue: readonly T[],
  total: number,
  at: number,
  firstTry: number,
  answered: boolean,
  lastCorrect: boolean | null,
): RetryQueue<T> {
  const isRetry = at >= total;
  const solved = at - (queue.length - total) + (answered ? 1 : 0);
  const current = queue[at];
  const done = at >= queue.length;
  const isLast = at + 1 >= queue.length;

  const self: RetryQueue<T> = {
    queue,
    total,
    at,
    current,
    firstTry,
    answered,
    lastCorrect,
    isRetry,
    solved,
    done,
    isLast,
    record(correct: boolean) {
      if (answered || current === undefined) return self;
      const nextQueue = correct ? queue : [...queue, current];
      const nextFirstTry = !isRetry && correct ? firstTry + 1 : firstTry;
      return makeRetryQueue(nextQueue, total, at, nextFirstTry, true, correct);
    },
    advance() {
      if (done) return self;
      return makeRetryQueue(queue, total, at + 1, firstTry, false, null);
    },
  };
  return self;
}

export function createRetryQueue<T>(items: readonly T[]): RetryQueue<T> {
  return makeRetryQueue([...items], items.length, 0, 0, false, null);
}
