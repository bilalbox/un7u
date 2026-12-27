import { describe, expect, it } from 'vitest';
import { loadExplanation, locales } from '../src/content';
import { appCurriculum } from '../src/lib/curriculum';
import { loadSettingsFrom, openDisplayContext } from '../src/lib/display';
import { loadIndex, searchExamples } from '../src/lib/examples';
import { createAttempt } from '../src/lib/question';
import { createMemoryStorage } from '../src/lib/storage';
import { wordsToAsk } from '../src/lib/words';
import { resolvePrompt, stringsFor } from '../src/ui';

const { catalog, drills, lessons } = appCurriculum;

describe('Display Context & Help Language', () => {
  it('shows Help Language only when toggled, persists choices automatically, and never mutates globals', async () => {
    const storage = createMemoryStorage();
    const display = await openDisplayContext({ storage, available: locales, deviceTag: 'ar' });

    display.chooseLocale('ar');
    display.chooseHelp('en');
    expect([display.shownLocale(), stringsFor(display.shownLocale()).next]).toEqual(['ar', 'التالي']);

    display.switchLocale();
    expect([display.shownLocale(), stringsFor(display.shownLocale()).next]).toEqual(['en', 'Next']);
    // What is saved is the choice, not the temporary shown language.
    expect(display.settings.locale).toBe('ar');
    expect(display.announcedLocale()).toBe('en');

    display.backToArabic();
    expect(display.shownLocale()).toBe('ar');
    expect(display.announcedLocale()).toBeNull();

    display.switchLocale();
    display.switchLocale();
    expect(display.shownLocale()).toBe('ar');

    // Every explicit setting update persists automatically behind the Storage seam.
    display.updateSettings({ theme: 'dark', size: 2, harakat: 'full', terms: 'khafd' });
    await display.flush();

    const reopened = await openDisplayContext({ storage, available: locales, deviceTag: 'en' });
    expect(reopened.settings).toMatchObject({
      locale: 'ar',
      localeChosen: true,
      help: 'en',
      theme: 'dark',
      size: 2,
      harakat: 'full',
      terms: 'khafd',
    });
  });

  it('does nothing without a Help Language, or when the chosen locale is not Arabic', async () => {
    const display = await openDisplayContext({ available: locales, deviceTag: 'ar' });
    display.chooseLocale('ar');
    display.chooseHelp('none');
    display.switchLocale();
    expect([display.shownLocale(), display.meaningLocale(), ...display.pageLocales()]).toEqual(['ar', 'ar', 'ar']);

    display.chooseHelp('id');
    display.chooseLocale('en');
    display.switchLocale();
    expect([display.shownLocale(), display.meaningLocale(), ...display.pageLocales()]).toEqual(['en', 'en', 'en']);
  });

  it('is none unless it was chosen', async () => {
    const read = async (saved: object) => (await loadSettingsFrom(createMemoryStorage({ settings: saved }), locales)).help;
    expect(await read({ version: 2, locale: 'ar', localeChosen: true })).toBe('none');
    expect(await read({ version: 2, locale: 'ar', localeChosen: true, help: 'id' })).toBe('id');
    for (const help of ['ar', 'fr', 3]) expect(await read({ version: 2, locale: 'ar', localeChosen: true, help })).toBe('none');
  });

  it('asks the words of a lesson, which Arabic alone does not', async () => {
    const display = await openDisplayContext({ available: locales, deviceTag: 'ar' });
    const empty = new Map();
    const lesson = appCurriculum.getLesson('fil-fail')!;
    display.chooseLocale('ar');
    expect(wordsToAsk(lesson, display.meaningLocale(), empty)).toEqual([]);
    display.chooseHelp('en');
    expect(wordsToAsk(lesson, display.meaningLocale(), empty).length).toBeGreaterThan(0);
  });

  it('is searched beside Arabic, and leaves the Arabic without translations', async () => {
    const find = async (...wanted: ('ar' | 'en')[]) => searchExamples(await loadIndex(...wanted), 'student');
    expect(await find('ar')).toEqual([]);
    const found = await find('ar', 'en');
    expect(found.map((f) => f.key)).toContain('fil-fail/e1');
    expect(found[0]!.texts.ar!.content.translations).toBeUndefined();
    expect(found[0]!.texts.en!.content.translations).toBeDefined();
  });
});

describe('a question whose page switches language', () => {
  it.each(lessons.map((l) => [l.id, l] as const))('%s: keeps its choices, blanks and bank in place', async (_, lesson) => {
    for (const locale of ['ar', 'en', 'id'] as const) {
      const { content } = await loadExplanation(lesson.id, locale);
      for (const item of catalog.authored(lesson)) {
        const base = createAttempt(item, { rng: () => 0.3 });
        const loc = base.localize(content);
        const [a, b] = [item.question, loc.item.question];
        const at = `${item.key} ${locale}`;
        expect(b.type, at).toBe(a.type);
        if (base.kind === 'choice' && loc.kind === 'choice') {
          expect(loc.options.map((c) => c.correct), at).toEqual(base.options.map((c) => c.correct));
          // A choice left in Arabic must stay in the exact same slot.
          for (const [i, { text }] of loc.options.entries()) {
            const was = base.options.findIndex((c) => c.text === text);
            if (was >= 0) expect(was, `${at}: ${text}`).toBe(i);
          }
        }
        if (a.type === 'find' && b.type === 'find') expect(b.sentence, at).toBe(a.sentence);
        if ((base.kind === 'cloze' && loc.kind === 'cloze') || (base.kind === 'type' && loc.kind === 'type')) {
          const parse = (t: string) =>
            [...t.matchAll(/\{(\^?)([^}]+)\}/g)].map((m) => ({ free: m[1] === '^', accepted: m[2]!.split('/') }));
          const [x, y] = [parse(base.text), parse(loc.text)];
          expect(y.map((k) => k.free), at).toEqual(x.map((k) => k.free));
          // One question has answers in the language of the page; the others are the same Arabic.
          if (item.key !== 'fil-fail/q10') expect(y, at).toEqual(x);
        }
        if (base.kind === 'cloze' && loc.kind === 'cloze') expect(loc.bank.length, at).toBe(base.bank.length);
      }
    }
  });

  it('is reworded when the app built it, too', async () => {
    const display = await openDisplayContext({ available: locales, deviceTag: 'ar' });
    display.chooseLocale('ar');
    display.chooseHelp('en');
    const passage = drills.quran[0]!;
    const n = passage.words.findIndex((w) => w.role);
    const items = [
      ...catalog.derived(appCurriculum.getLesson('irab')!),
      catalog.drillItem('quran', passage, n, { seen: 0, level: 0, knownRoles: new Set() }),
    ];
    const asked = items.flatMap(({ question: q }) => ('prompt' in q ? [q.prompt] : []));
    expect(asked.length).toBeGreaterThan(3);
    const arabic = asked.map((p) => resolvePrompt(p, stringsFor(display.shownLocale())));
    display.switchLocale();
    for (const [i, prompt] of asked.entries()) {
      const translated = resolvePrompt(prompt, stringsFor(display.shownLocale()));
      expect(translated).toMatch(/[a-z]/i);
      expect(translated).not.toBe(arabic[i]);
    }
  });
});
