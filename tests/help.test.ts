import { afterEach, describe, expect, it } from 'vitest';
import { drills, getLesson, lessons, loadExplanation, locales } from '../src/content';
import { catalog } from '../src/lib/catalog';
import { loadSettingsFrom } from '../src/lib/display';
import { backToArabic, chooseHelp, chooseLocale, meaningLocale, pageLocales, settings, shownLocale, switchLocale } from '../src/lib/display.svelte';
import { loadIndex, searchExamples } from '../src/lib/examples';
import { createAttempt } from '../src/lib/question';
import { createMemoryStorage } from '../src/lib/storage';
import { wordsToAsk } from '../src/lib/words';
import { digits, resolvePrompt, ui } from '../src/ui';

afterEach(() => {
  chooseHelp('none');
  chooseLocale('ar');
});

describe('the help language', () => {
  it('is shown only when asked for, and only for a while', () => {
    chooseLocale('ar');
    chooseHelp('en');
    expect([shownLocale(), ui.next, digits(3)]).toEqual(['ar', 'التالي', '٣']);
    switchLocale();
    expect([shownLocale(), ui.next, digits(3)]).toEqual(['en', 'Next', '3']);
    // What is saved is the choice, not what is shown.
    expect(settings.locale).toBe('ar');
    backToArabic();
    expect(shownLocale()).toBe('ar');
    switchLocale();
    switchLocale();
    expect(shownLocale()).toBe('ar');
  });
  it('does nothing without one, or in another language', () => {
    chooseLocale('ar');
    chooseHelp('none');
    switchLocale();
    expect([shownLocale(), meaningLocale(), ...pageLocales()]).toEqual(['ar', 'ar', 'ar']);
    chooseHelp('id');
    chooseLocale('en');
    switchLocale();
    expect([shownLocale(), meaningLocale(), ...pageLocales()]).toEqual(['en', 'en', 'en']);
  });
  it('is none unless it was chosen', async () => {
    const read = async (saved: object) => (await loadSettingsFrom(createMemoryStorage({ settings: saved }), locales)).help;
    expect(await read({ version: 2, locale: 'ar', localeChosen: true })).toBe('none');
    expect(await read({ version: 2, locale: 'ar', localeChosen: true, help: 'id' })).toBe('id');
    for (const help of ['ar', 'fr', 3]) expect(await read({ version: 2, locale: 'ar', localeChosen: true, help })).toBe('none');
  });
  it('asks the words of a lesson, which Arabic alone does not', () => {
    const empty = new Map();
    const lesson = getLesson('fil-fail')!;
    chooseLocale('ar');
    expect(wordsToAsk(lesson, meaningLocale(), empty)).toEqual([]);
    chooseHelp('en');
    expect(wordsToAsk(lesson, meaningLocale(), empty).length).toBeGreaterThan(0);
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
  it('is reworded when the app built it, too', () => {
    chooseLocale('ar');
    chooseHelp('en');
    const passage = drills.quran[0]!;
    const n = passage.words.findIndex((w) => w.role);
    const items = [
      ...catalog.derived(getLesson('irab')!),
      catalog.drillItem('quran', passage, n, { seen: 0, level: 0, knownRoles: new Set() }),
    ];
    const asked = items.flatMap(({ question: q }) => ('prompt' in q ? [q.prompt] : []));
    expect(asked.length).toBeGreaterThan(3);
    const arabic = asked.map((p) => resolvePrompt(p));
    switchLocale();
    for (const [i, prompt] of asked.entries()) {
      expect(resolvePrompt(prompt)).toMatch(/[a-z]/i);
      expect(resolvePrompt(prompt)).not.toBe(arabic[i]);
    }
  });
});
