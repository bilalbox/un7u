import { beforeEach, describe, expect, it } from 'vitest';
import { drills, getLesson, lessons } from '../src/content';
import type { LabelQuestion } from '../src/content/types';
import { askedIn, loadIndex, passageIndex, searchExamples } from '../src/lib/examples.svelte';
import { checkLabels, endingsOf } from '../src/lib/labels';
import { answer, canPractise, closedBy, dueCount, freeDrill, masteries, missingFor, practiceQuiz, resetProgress, saveQuiz, saveStep } from '../src/lib/progress.svelte';
import { labels, lessonQuiz } from '../src/lib/questions';
import { readSettings } from '../src/lib/settings.svelte';

const all = lessons.flatMap((lesson) => labels(lesson).map((i) => ({ lesson, key: i.key, q: i.question as LabelQuestion })));
const ask = (key: string) => all.find((a) => a.key === key)?.q;

describe('questions on a whole sentence', () => {
  it('can be answered, with something wrong to choose too', () => {
    for (const { key, q } of all) {
      const asked = q.words.filter((w) => w.answer !== undefined);
      expect(asked.length, key).toBeGreaterThanOrEqual(2);
      for (const w of asked) expect(q.options, key).toContain(w.answer);
      expect(new Set(q.options).size, key).toBe(q.options.length);
      expect(q.options.length, key).toBeGreaterThan(new Set(asked.map((w) => w.answer)).size);
      expect(checkLabels(q, q.words.map((w) => w.answer ?? null)).every(Boolean), key).toBe(true);
      expect(checkLabels(q, q.words.map(() => null)).every(Boolean), key).toBe(false);
    }
  });
  it('writes each word as the example does when its ending is right, and differently when not', () => {
    for (const { lesson, key, q } of all.filter((a) => a.q.kind === 'endings')) {
      const example = lesson.examples.find((e) => key === `${lesson.id}/${e.id}-endings`)!;
      q.words.forEach((w, n) => {
        const text = example.words[n]!.text;
        expect(w.answer ? w.forms![w.answer] : w.text).toBe(text);
        if (w.answer) expect(Object.values(w.forms!).filter((f) => f === text)).toHaveLength(1);
        if (w.answer) expect(w.text).not.toBe(text);
      });
    }
  });
  it('adds and drops the silent alif with the fatha', () => {
    const forms = (text: string, irab: string) => Object.values(endingsOf({ text, irab })!.forms!);
    expect(forms('رَجُلٌ', 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة')).toEqual(['رَجُلٌ', 'رَجُلًا', 'رَجُلٍ', 'رَجُلْ']);
    expect(endingsOf({ text: 'رَجُلًا', irab: 'مفعول به منصوب، وعلامة نصبه الفتحة الظاهرة' })!.text).toBe('رَجُل');
    expect(forms('مَدْرَسَةٌ', 'خبر مرفوع، وعلامة رفعه الضمة الظاهرة')[1]).toBe('مَدْرَسَةً');
  });
  it('never offers a role that could be defended', () => {
    for (const { key, q } of all.filter((a) => a.q.kind === 'roles')) {
      const roles = q.words.map((w) => w.answer!);
      if (roles.some((r) => r.startsWith('مبتدأ'))) expect(q.options.filter((o) => !roles.includes(o)), key).not.toContain('خبر');
      if (roles.includes('مضاف إليه')) expect(q.options, key).not.toContain('اسم مخفوض');
    }
  });
  it('leaves out an ending that depends on what is meant', () => {
    // «ما تزرع تأكل» may be a condition or not.
    expect(ask('adawat-ma/e1-endings')).toBeUndefined();
    expect(ask('nawasib/e6-endings')).toBeUndefined();
    expect(ask('jawazim/e4-endings')).toBeDefined();
  });
  it('asks only basic roles, and no endings, before i\'rab is taught', () => {
    const early = all.filter((a) => a.lesson.early);
    expect(early.length).toBeGreaterThan(20);
    expect(early.every((a) => a.q.kind === 'roles')).toBe(true);
    expect(ask('fil-fail/e1-roles')!.options).not.toContain('مفعول به');
  });
  it('comes once of each kind in a lesson quiz', () => {
    const kinds = lessonQuiz(getLesson('hal')!).flatMap((i) => (i.question.type === 'label' ? [i.question.kind] : []));
    expect(kinds.toSorted()).toEqual(['endings', 'roles']);
  });
});

describe('search in the examples', () => {
  const find = async (query: string, locale: 'ar' | 'en' = 'en') => searchExamples(await loadIndex(locale), query).map((f) => f.key);
  it('finds a word with or without its marks, ending and article', async () => {
    const plain = await find('طالب');
    expect(plain).toContain('fil-fail/e1');
    expect(await find('الطَّالِبُ')).toEqual(plain);
  });
  it('finds the translation', async () => {
    expect(await find('student')).toContain('fil-fail/e1');
    expect(await find('student', 'ar')).toEqual([]);
  });
  it('finds a term, the lesson about it first, by either name', async () => {
    expect((await find('حال'))[0]).toBe('hal/e1');
    expect((await find('ḥāl'))[0]).toBe('hal/e1');
    expect(await find('مجرور')).toEqual(await find('مخفوض'));
  });
  it('does not take a short word for the start of a longer one', async () => {
    expect(await find('من')).not.toContain('hal/e1');
  });
  it('finds nothing for nothing', async () => {
    for (const q of ['', ' ', 'ـ', '?']) expect(await find(q)).toEqual([]);
  });
});

describe('what the search gives away', () => {
  beforeEach(resetProgress);
  it('keeps a sentence of a quiz closed until that lesson is complete', () => {
    expect(askedIn.get('fil-fail/e1')?.map((l) => l.id)).toContain('fil-fail');
    expect(closedBy('fil-fail/e1')).toBeDefined();
    for (const l of askedIn.get('fil-fail/e1')!) saveQuiz(l.id, 1);
    expect(closedBy('fil-fail/e1')).toBeUndefined();
    expect(closedBy('hal/e2')).toBeUndefined();
  });
  it('practises only opened lessons, one question for each example', () => {
    const hal = getLesson('hal')!;
    expect(practiceQuiz(null)).toEqual([]);
    expect(practiceQuiz(['hal/e2'])).toEqual([]);
    saveStep('hal', 1);
    const items = practiceQuiz(null);
    expect(items).toHaveLength(hal.examples.filter((e) => canPractise(hal, e)).length);
    expect(items.every((i) => i.question.type === 'label')).toBe(true);
    expect(practiceQuiz(['hal/e2', 'fail/e1'])).toHaveLength(1);
  });
});

describe('passages before their lessons', () => {
  beforeEach(resetProgress);
  it('are found by a word, a term and their source', () => {
    const find = (q: string) => searchExamples(passageIndex, q);
    expect(find('الله').length).toBeGreaterThan(5);
    expect(find('حال').length).toBeGreaterThan(0);
    const { source } = drills.quran[0]!;
    expect(find(source).map((p) => p.passage.source)).toContain(source);
  });
  it('can be tried from the start, each word naming the lessons it needs', () => {
    for (const from of ['quran', 'hadith', 'hikam', 'found'] as const) {
      const items = freeDrill(from);
      expect(items).toHaveLength(10);
      expect(new Set(items.map((i) => i.key)).size).toBe(10);
      expect(items.every((i) => i.early!.length > 0 && (from === 'found' || i.collection === from))).toBe(true);
    }
    const { id } = drills.hadith[0]!;
    expect(freeDrill('found', [id]).every((i) => i.passage!.id === id)).toBe(true);
  });
  it('record nothing until the lessons are complete', () => {
    const before = masteries();
    for (const i of freeDrill('quran')) answer(i, false);
    for (const i of freeDrill('quran')) answer(i, true);
    expect(dueCount()).toBe(0);
    expect(masteries()).toEqual(before);
    for (const l of lessons) saveQuiz(l.id, 1);
    const items = freeDrill('quran');
    expect(items.every((i) => !i.early)).toBe(true);
    for (const i of items) answer(i, false);
    expect(dueCount()).toBe(10);
  });
  it('name only the lessons that are left', () => {
    const word = Object.values(drills).flat().flatMap((p) => p.words).find((w) => w.needs?.length === 2)!;
    expect(missingFor(word).map((l) => l.id)).toEqual(word.needs);
    saveQuiz(word.needs![0]!, 1);
    expect(missingFor(word).map((l) => l.id)).toEqual([word.needs![1]]);
  });
});

describe('settings saved by an earlier version', () => {
  const read = (saved: object) => {
    const store = { getItem: () => JSON.stringify(saved) };
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
    try {
      return readSettings();
    } finally {
      if (before) Object.defineProperty(globalThis, 'localStorage', before);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  };
  it('move to الجر once, and lose the dots', () => {
    const old = read({ terms: 'khafd', marks: 'dots', theme: 'dark', locale: 'en', localeChosen: true });
    expect(old).toMatchObject({ terms: 'jarr', theme: 'dark', locale: 'en' });
    expect(old).not.toHaveProperty('marks');
    expect(read({ ...old, terms: 'khafd' }).terms).toBe('khafd');
  });
});
