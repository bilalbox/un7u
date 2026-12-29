import { describe, expect, it } from 'vitest';
import { appCurriculum } from '../src/lib/curriculum';
import { formatTerm } from '../src/lib/display';
import { formatHash, parseHash, routeToSessionMode, type Route } from '../src/lib/route';
import { UNITS, loadExplanation, locales, titleGlosses } from '../src/content';
import { lessonTitle, stringsFor, uiTitle, unitTitle, type Strings } from '../src/ui';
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
    const ctx = { locale, term: (s: string) => formatTerm(s, 'jarr') };
    const titles = HASHES.map((hash) => {
      const at = parseHash(hash);
      return screenTitle(at, 'id' in at ? appCurriculum.getLesson(at.id) : undefined, ctx);
    });
    expect(new Set(titles).size).toBe(HASHES.length);
    for (const title of titles) expect(title).toContain('اُنْحُ');
  });
});

/** Every title the interface names; each is shown in Arabic with its translation below. */
const UI_TITLES: Record<string, (s: Strings) => string> = {
  settings: (s) => s.settings,
  drills: (s) => s.drills,
  examples: (s) => s.examples,
  vocab: (s) => s.vocab,
  vocabReviewTitle: (s) => s.vocabReviewTitle,
  reviewTitle: (s) => s.reviewTitle,
  mastery: (s) => s.mastery,
  masteryGrew: (s) => s.masteryGrew,
  readParsing: (s) => s.readParsing,
  wordsTitle: (s) => s.wordsTitle,
  lessonTerms: (s) => s.lessonTerms,
  summary: (s) => s.summary,
  tree: (s) => s.tree,
  matn: (s) => s.matn,
  matnOf: (s) => s.matnOf('قواعد الإعراب'),
  quran: (s) => s.collections.quran,
  hadith: (s) => s.collections.hadith,
  hikam: (s) => s.collections.hikam,
  mixed: (s) => s.drillStyles.mixed,
  tape: (s) => s.drillStyles.tape,
  audit: (s) => s.drillStyles.audit,
  numbers: (s) => s.numbers.title,
  composer: (s) => s.numbers.composerTitle,
};

describe('titles', () => {
  const arabicOnly = (s: string) => /[\u0621-\u064a]/.test(s) && !/[a-z]/i.test(s);

  it('are in Arabic alone in Arabic', () => {
    for (const pick of Object.values(UI_TITLES)) expect(uiTitle(pick, 'ar')).toEqual({ ar: pick(stringsFor('ar')) });
    for (const l of appCurriculum.lessons) expect(lessonTitle(l, 'ar')).toEqual({ ar: l.title });
    for (const n of Object.keys(UNITS)) expect(unitTitle(Number(n), 'ar')).toEqual({ ar: UNITS[Number(n)] });
  });

  it.each(['en', 'id'] as const)('are in Arabic with a translation in %s', async (locale) => {
    const pairs = [
      ...Object.entries(UI_TITLES).map(([name, pick]) => [name, uiTitle(pick, locale)] as const),
      ...appCurriculum.lessons.map((l) => [l.id, lessonTitle(l, locale)] as const),
      ...Object.keys(UNITS).map((n) => [`unit ${n}`, unitTitle(Number(n), locale)] as const),
    ];
    for (const { id } of appCurriculum.lessons) {
      const [arabic, own] = await Promise.all([loadExplanation(id, 'ar'), loadExplanation(id, locale)]);
      arabic.content.cards.forEach((c, i) =>
        pairs.push([`${id} card ${i + 1}`, { ar: c.title, gloss: own.content.cards[i]!.title }]),
      );
    }
    for (const [name, { ar, gloss }] of pairs) {
      expect(arabicOnly(ar), `${name}: ${ar}`).toBe(true);
      // A translation left in Arabic would say the title twice.
      expect(gloss && !arabicOnly(gloss), `${name}: ${gloss}`).toBe(true);
    }
  });

  it('name only lessons and units that exist, and the numbers drill as its lesson', () => {
    expect(Object.keys(titleGlosses.lessons)).toEqual(appCurriculum.lessons.map((l) => l.id));
    expect(Object.keys(titleGlosses.units)).toEqual(Object.keys(UNITS));
    for (const locale of ['en', 'id'] as const)
      expect(stringsFor(locale).numbers.title).toBe(titleGlosses.lessons['adad']![locale]);
  });
});

describe('grammar terms', () => {
  // Quoted sources and names (‘Abdullah) are left alone: only the terms themselves are looked for, and not in ids.
  const latin = /\bi[‘’ʿ'`]r[aā]b|fat[ḥh]+a[ht]?\b|\bkasrah?\b|\b[dḍ]amm?ah?\b|\bnas[ḥh]?ab\b|\baccusative\b|[\u0621-\u0652]nya\b/i;
  const files = import.meta.glob<string>(
    ['../src/content/lessons/*/{en,id}.json', '../src/content/{glossary,titles}.json', '../src/ui/{en,id}.ts'],
    { query: '?raw', import: 'default', eager: true },
  );

  it('are in Arabic script in every language', () => {
    expect(Object.keys(files).length).toBeGreaterThan(100);
    const found = Object.entries(files).flatMap(([path, text]) =>
      text.split('\n').filter((line) => latin.test(line.replace(/"[^"]*":/g, ''))).map((line) => `${path}: ${line.trim().slice(0, 160)}`),
    );
    expect(found).toEqual([]);
  });
});
