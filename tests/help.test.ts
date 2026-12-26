import { afterEach, describe, expect, it } from 'vitest';
import { drills, getLesson, lessons, loadExplanation } from '../src/content';
import { drillItem } from '../src/lib/drills';
import { loadIndex, searchExamples } from '../src/lib/examples.svelte';
import { authored, bank, choices, derived, localize, parseBlanks, say } from '../src/lib/questions';
import { backToArabic, chooseHelp, chooseLocale, meaningLocale, pageLocales, readSettings, settings, shownLocale, switchLocale } from '../src/lib/settings.svelte';
import { clearWords, wordsToAsk } from '../src/lib/words.svelte';
import { digits, ui } from '../src/ui';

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
  it('is none unless it was chosen', () => {
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const read = (saved: object) => {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify(saved) } });
      try {
        return readSettings().help;
      } finally {
        if (before) Object.defineProperty(globalThis, 'localStorage', before);
        else delete (globalThis as { localStorage?: unknown }).localStorage;
      }
    };
    expect(read({ version: 2, locale: 'ar', localeChosen: true })).toBe('none');
    expect(read({ version: 2, locale: 'ar', localeChosen: true, help: 'id' })).toBe('id');
    for (const help of ['ar', 'fr', 3]) expect(read({ version: 2, locale: 'ar', localeChosen: true, help })).toBe('none');
  });
  it('asks the words of a lesson, which Arabic alone does not', () => {
    clearWords();
    const lesson = getLesson('fil-fail')!;
    chooseLocale('ar');
    expect(wordsToAsk(lesson, meaningLocale())).toEqual([]);
    chooseHelp('en');
    expect(wordsToAsk(lesson, meaningLocale()).length).toBeGreaterThan(0);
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
      for (const item of authored(lesson)) {
        const [a, b] = [item.question, localize(item, content).question];
        const at = `${item.key} ${locale}`;
        expect(b.type, at).toBe(a.type);
        if (a.type === 'choice' && b.type === 'choice') {
          expect(choices(b).map((c) => c.correct), at).toEqual(choices(a).map((c) => c.correct));
          // A choice left in Arabic must be the same one, or a switch would move it.
          for (const [i, { text }] of choices(b).entries()) {
            const was = choices(a).findIndex((c) => c.text === text);
            if (was >= 0) expect(was, `${at}: ${text}`).toBe(i);
          }
        }
        if (a.type === 'find' && b.type === 'find') expect(b.sentence, at).toBe(a.sentence);
        if ((a.type === 'cloze' && b.type === 'cloze') || (a.type === 'type' && b.type === 'type')) {
          const [x, y] = [parseBlanks(a.text).blanks, parseBlanks(b.text).blanks];
          expect(y.map((k) => k.free), at).toEqual(x.map((k) => k.free));
          // One question has answers in the language of the page; the others are the same Arabic.
          if (item.key !== 'fil-fail/q10') expect(y, at).toEqual(x);
        }
        if (a.type === 'cloze' && b.type === 'cloze') expect(bank(b).length, at).toBe(bank(a).length);
      }
    }
  });
  it('is reworded when the app built it, too', () => {
    chooseLocale('ar');
    chooseHelp('en');
    const passage = drills.quran[0]!;
    const n = passage.words.findIndex((w) => w.role);
    const items = [...derived(getLesson('irab')!), drillItem('quran', passage, n, { seen: 0, level: 0, known: new Set() })];
    const asked = items.flatMap(({ question: q }) => ('prompt' in q ? [q.prompt] : []));
    expect(asked.length).toBeGreaterThan(3);
    const arabic = asked.map(say);
    switchLocale();
    for (const [i, prompt] of asked.entries()) {
      expect(say(prompt)).toMatch(/[a-z]/i);
      expect(say(prompt)).not.toBe(arabic[i]);
    }
  });
});
