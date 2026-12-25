/** Spaced repetition with Leitner boxes. */

export interface QuestionRecord {
  key: string;
  /** 0 = missed last time; each success on a due day moves it up one. */
  box: number;
  /** When to ask it again (ms). */
  due: number;
  seen: number;
  right: number;
}

const DAY = 86_400_000;
/** Days to wait after reaching each box. */
export const WAIT = [0, 1, 3, 7, 16, 35] as const;
/** From this box on, a question counts as mastered. */
export const MASTERED = 3;

export function grade(
  record: QuestionRecord | undefined,
  key: string,
  correct: boolean,
  now: number,
): QuestionRecord {
  const r = record ?? { key, box: 0, due: 0, seen: 0, right: 0 };
  const next = { ...r, seen: r.seen + 1, right: r.right + (correct ? 1 : 0) };
  if (!correct) return { ...next, box: 0, due: now };
  // Repeating a quiz on the same day is fine but does not count as remembering.
  if (now < r.due) return next;
  const box = Math.min(r.box + 1, WAIT.length - 1);
  return { ...next, box, due: startOfDay(now) + WAIT[box]! * DAY };
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
