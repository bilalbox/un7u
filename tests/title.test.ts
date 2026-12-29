import { describe, expect, it } from 'vitest';
import { locales } from '../src/content';
import { appCurriculum } from '../src/lib/curriculum';
import { formatTerm } from '../src/lib/display';
import { formatHash, parseHash, routeToSessionMode, type Route } from '../src/lib/route';
import { stringsFor } from '../src/ui';
import { screenTitle } from '../src/ui/title';

const ROUTES: readonly Route[] = [
  { name: 'home' },
  { name: 'options' },
  { name: 'drills' },
  { name: 'drill', collection: 'quran' },
  { name: 'drill-numbers' },
  { name: 'try-numbers' },
  { name: 'drill', collection: 'quran', style: 'tape' },
  { name: 'drill', collection: 'hadith', style: 'audit' },
  { name: 'try', from: 'quran', query: '' },
  { name: 'try', from: 'hikam', query: '', style: 'tape' },
  { name: 'try', from: 'found', query: 'الله' },
  { name: 'examples', query: '' },
  { name: 'examples', query: 'حال' },
  { name: 'practice', query: '' },
  { name: 'practice', query: 'فاعل' },
  { name: 'review' },
  { name: 'words' },
  { name: 'words-review' },
  { name: 'lesson', id: 'fil-fail' },
  { name: 'quiz', id: 'fil-fail' },
  { name: 'lesson-drill', id: 'fil-fail' },
  { name: 'lesson-drill', id: 'fil-fail', style: 'tape' },
  { name: 'lesson-drill', id: 'fil-fail', style: 'audit' },
];

const HASHES = [
  '', 'options', 'drills', 'drill-quran', 'drill-numbers', 'try-numbers', 'drill-quran?style=tape', 'drill-quran?style=audit',
  'try-quran', 'try-quran?style=tape', 'try-quran?style=audit', 'try-found?q=x',
  'examples', 'practice', 'review', 'words', 'words-review', 'lesson-fil-fail',
  'quiz-fil-fail', 'drill-lesson-fil-fail', 'drill-lesson-fil-fail?style=tape',
  'drill-lesson-fil-fail?style=audit', 'lesson-none',
];

describe('Route codec', () => {
  it('round-trips every Route through formatHash and parseHash', () => {
    for (const r of ROUTES) {
      expect(parseHash(formatHash(r))).toEqual(r);
    }
  });

  it('parses #drill-lesson-<id> without colliding with lesson, quiz, or collection drills', () => {
    expect(parseHash('#drill-lesson-hal')).toEqual({ name: 'lesson-drill', id: 'hal' });
    expect(parseHash('#lesson-hal')).toEqual({ name: 'lesson', id: 'hal' });
    expect(parseHash('#quiz-hal')).toEqual({ name: 'quiz', id: 'hal' });
    expect(parseHash('#drill-quran')).toEqual({ name: 'drill', collection: 'quran' });
    expect(parseHash('#drill-hadith')).toEqual({ name: 'drill', collection: 'hadith' });
    expect(parseHash('#drill-hikam')).toEqual({ name: 'drill', collection: 'hikam' });
  });

  it('maps practice routes to typed SessionModes and returns null for unknown lessons or non-session routes', () => {
    const hal = appCurriculum.getLesson('hal')!;
    expect(routeToSessionMode({ name: 'quiz', id: 'hal' }, appCurriculum.getLesson)).toEqual({ kind: 'lesson', lesson: hal });
    expect(routeToSessionMode({ name: 'lesson-drill', id: 'hal' }, appCurriculum.getLesson)).toEqual({ kind: 'lesson-drill', lesson: hal });
    expect(routeToSessionMode({ name: 'lesson-drill', id: 'hal', style: 'tape' }, appCurriculum.getLesson)).toBeNull();
    expect(routeToSessionMode({ name: 'lesson-drill', id: 'hal', style: 'audit' }, appCurriculum.getLesson)).toBeNull();
    expect(routeToSessionMode({ name: 'drill', collection: 'quran' }, appCurriculum.getLesson)).toEqual({ kind: 'drill', collection: 'quran' });
    expect(routeToSessionMode({ name: 'drill', collection: 'quran', style: 'tape' }, appCurriculum.getLesson)).toBeNull();
    expect(routeToSessionMode({ name: 'try', from: 'hikam', query: '', style: 'audit' }, appCurriculum.getLesson)).toBeNull();
    expect(routeToSessionMode({ name: 'try', from: 'found', query: 'حال' }, appCurriculum.getLesson)).toEqual({ kind: 'free', from: 'found', query: 'حال' });
    expect(routeToSessionMode({ name: 'practice', query: 'فاعل' }, appCurriculum.getLesson)).toEqual({ kind: 'practice', query: 'فاعل' });
    expect(routeToSessionMode({ name: 'review' }, appCurriculum.getLesson)).toEqual({ kind: 'review' });
    expect(routeToSessionMode({ name: 'quiz', id: 'missing' }, appCurriculum.getLesson)).toBeNull();
    expect(routeToSessionMode({ name: 'home' }, appCurriculum.getLesson)).toBeNull();
  });
});

describe.each(locales)('screen titles in %s', (locale) => {
  it('gives every screen its own title, with the app name in it', () => {
    const ctx = { ui: stringsFor(locale), term: (s: string) => formatTerm(s, 'jarr') };
    const titles = HASHES.map((hash) => {
      const at = parseHash(hash);
      return screenTitle(at, 'id' in at ? appCurriculum.getLesson(at.id) : undefined, ctx);
    });
    expect(new Set(titles).size).toBe(HASHES.length);
    for (const title of titles) expect(title).toContain('اُنْحُ');
  });
});
