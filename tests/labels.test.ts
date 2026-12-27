import { describe, expect, it } from 'vitest';
import { locales } from '../src/content';
import { appCurriculum } from '../src/lib/curriculum';
import { loadSettingsFrom } from '../src/lib/display';
import { createPassageIndexLoader, loadIndex, loadPassageIndex, passageIndex, searchCorpus, searchExamples } from '../src/lib/examples';
import { analyze } from '../src/lib/irab';
import { openLearnerProgress } from '../src/lib/progress';
import { createAttempt, type AskedLabel, type Item } from '../src/lib/question';
import { buildFreeDrill, buildPracticeQuiz } from '../src/lib/session';
import { createMemoryStorage } from '../src/lib/storage';

const { askedIn, catalog, drills, getLesson, lessons } = appCurriculum;

const all = lessons.flatMap((lesson) => catalog.labels(lesson).map((item) => ({ lesson, key: item.key, item, q: item.question })));
const ask = (key: string) => all.find((a) => a.key === key)?.q;

describe('questions on a whole sentence', () => {
  it('can be answered, with something wrong to choose too', () => {
    for (const { key, item, q } of all) {
      const asked = q.words.filter((w) => w.answer !== undefined);
      expect(asked.length, key).toBeGreaterThanOrEqual(2);
      for (const w of asked) expect(q.options, key).toContain(w.answer);
      expect(new Set(q.options).size, key).toBe(q.options.length);
      expect(q.options.length, key).toBeGreaterThan(new Set(asked.map((w) => w.answer)).size);
      let attempt = createAttempt(item as Item<AskedLabel>);
      expect(attempt.canSubmit, key).toBe(false);
      for (const w of attempt.words) {
        if (w.asked) attempt = attempt.selectWord(w.index).assign(w.answer);
      }
      expect(attempt.canSubmit, key).toBe(true);
      expect(attempt.submit().result?.correct, key).toBe(true);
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
    const forms = (text: string, irab: string) => Object.values(analyze({ text, irab }).endings!.forms);
    expect(forms('رَجُلٌ', 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة')).toEqual(['رَجُلٌ', 'رَجُلًا', 'رَجُلٍ', 'رَجُلْ']);
    expect(analyze({ text: 'رَجُلًا', irab: 'مفعول به منصوب، وعلامة نصبه الفتحة الظاهرة' }).endings!.text).toBe('رَجُل');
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
    const kinds = catalog.lessonQuiz(getLesson('hal')!).flatMap((i) => (i.question.type === 'label' ? [i.question.kind] : []));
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
  const fresh = () => openLearnerProgress({ curriculum: appCurriculum });
  it('keeps a sentence of a quiz closed until that lesson is complete', async () => {
    const progress = await fresh();
    expect(askedIn.get('fil-fail/e1')?.map((l) => l.id)).toContain('fil-fail');
    expect(progress.closedBy('fil-fail/e1')).toBeDefined();
    for (const l of askedIn.get('fil-fail/e1')!) progress.record({ type: 'quiz', lessonId: l.id, share: 1 });
    expect(progress.closedBy('fil-fail/e1')).toBeUndefined();
    expect(progress.closedBy('hal/e2')).toBeUndefined();
  });
  it('practises only opened lessons, one question for each example', async () => {
    const progress = await fresh();
    const deps = { progress, harakat: 'fade' as const };
    const hal = getLesson('hal')!;
    expect(buildPracticeQuiz(null, deps)).toEqual([]);
    expect(buildPracticeQuiz(['hal/e2'], deps)).toEqual([]);
    progress.record({ type: 'step', lessonId: 'hal', step: 1 });
    // Closing examples are rejected directly by LearnerProgress.canPractise
    for (const closing of hal.examples.filter((e) => e.closing)) {
      expect(progress.canPractise(hal, closing.id)).toBe(false);
    }
    const items = buildPracticeQuiz(null, deps);
    expect(items).toHaveLength(hal.examples.filter((e) => progress.canPractise(hal, e.id)).length);
    expect(items.every((i) => i.question.type === 'label')).toBe(true);
    expect(buildPracticeQuiz(['hal/e2', 'fail/e1'], deps)).toHaveLength(1);

    // Unified searchCorpus combines examples, passages, glossary hits, and practice eligibility
    const [allExamples, allPassages] = await Promise.all([loadIndex('en'), loadPassageIndex('en')]);
    const hit = searchCorpus('حال', { examples: allExamples, passages: allPassages, locale: 'en', progress });
    expect(hit.examples.length).toBeGreaterThan(0);
    expect(hit.passages.length).toBeGreaterThan(0);
    expect(hit.glossaryHits.some((g) => g.term === 'حال')).toBe(true);
    expect(hit.practiceKeys.length).toBeGreaterThan(0);
    expect(hit.practiceKeys.length).toBeLessThanOrEqual(hit.practiceableCount);
  });
  it('keeps closing Qur\'an/Hadith examples out of derived quizzes while making them searchable', async () => {
    for (const lesson of lessons) {
      const closingIds = new Set(lesson.examples.filter((e) => e.closing).map((e) => e.id));
      expect(closingIds.size, lesson.id).toBeGreaterThanOrEqual(2);
      for (const item of catalog.derived(lesson)) {
        expect(closingIds.has(item.exampleId ?? ''), `${lesson.id}/${item.key}`).toBe(false);
      }
      for (const id of closingIds) {
        expect(askedIn.has(`${lesson.id}/${id}`), `${lesson.id}/${id}`).toBe(false);
      }
    }
    const enIndex = await loadIndex('en');
    // Search by English translation and by Arabic source name
    expect(searchExamples(enIndex, 'extremists').map((f) => f.key)).toContain('fil-fail/e8');
    expect(searchExamples(enIndex, 'الرحمن').some((f) => f.example.closing)).toBe(true);
    const idIndex = await loadIndex('id');
    expect(searchExamples(idIndex, 'binasalah').map((f) => f.key)).toContain('fil-fail/e8');
  });
});

describe('passages before their lessons', () => {
  const fresh = () => openLearnerProgress({ curriculum: appCurriculum });
  it('are found by a word, a term and their source', () => {
    const find = (q: string) => searchExamples(passageIndex, q);
    expect(find('الله').length).toBeGreaterThan(5);
    expect(find('حال').length).toBeGreaterThan(0);
    const { source } = drills.quran[0]!;
    expect(find(source).map((p) => p.passage.source)).toContain(source);
  });
  it('are found by English and Indonesian translation when loaded, and leave Arabic without translations', async () => {
    const ar = await loadPassageIndex('ar');
    expect(searchExamples(ar, 'sword')).toEqual([]);
    expect(ar.every((p) => p.translations === undefined)).toBe(true);

    const en = await loadPassageIndex('en');
    expect(searchExamples(en, 'sword').map((p) => p.passage.id)).toContain('m1');
    expect(en.find((p) => p.passage.id === 'q1-2')?.translations?.en).toMatch(/praise/i);

    const both = await loadPassageIndex('ar', 'id');
    expect(searchExamples(both, 'pedang').map((p) => p.passage.id)).toContain('m1');
    expect(both.find((p) => p.passage.id === 'q1-2')?.translations?.ar).toBeUndefined();
    expect(both.find((p) => p.passage.id === 'q1-2')?.translations?.id).toMatch(/Segala puji/i);
  });
  it('evicts failed passage index loads so a retry can succeed', async () => {
    let calls = 0;
    const loader = createPassageIndexLoader(async () => {
      calls++;
      if (calls === 1) throw new Error('offline');
      return { en: { 'q1-2': 'All praise is due to Allah.' } };
    });
    await expect(loader('en')).rejects.toThrow('offline');
    const loaded = await loader('en');
    expect(calls).toBe(2);
    expect(loaded.find((p) => p.passage.id === 'q1-2')?.translations?.en).toBe('All praise is due to Allah.');
  });
  it('can be tried from the start, each word naming the lessons it needs', async () => {
    const progress = await fresh();
    const deps = { progress, harakat: 'fade' as const };
    for (const from of ['quran', 'hadith', 'hikam', 'found'] as const) {
      const items = buildFreeDrill(from, null, deps);
      expect(items).toHaveLength(10);
      expect(new Set(items.map((i) => i.key)).size).toBe(10);
      expect(items.every((i) => i.early!.length > 0 && (from === 'found' || i.collection === from))).toBe(true);
    }
    const { id } = drills.hadith[0]!;
    expect(buildFreeDrill('found', [id], deps).every((i) => i.passage!.id === id)).toBe(true);
  });
  it('record nothing until the lessons are complete', async () => {
    const progress = await fresh();
    const deps = { progress, harakat: 'fade' as const };
    const before = progress.snapshot().overallMastery;
    for (const i of buildFreeDrill('quran', null, deps)) if (!i.early?.length) progress.record({ type: 'answer', key: i.key, correct: false });
    for (const i of buildFreeDrill('quran', null, deps)) if (!i.early?.length) progress.record({ type: 'answer', key: i.key, correct: true });
    expect(progress.snapshot().dueKeys).toHaveLength(0);
    expect(progress.snapshot().overallMastery).toBe(before);
    for (const l of lessons) progress.record({ type: 'quiz', lessonId: l.id, share: 1 });
    const items = buildFreeDrill('quran', null, deps);
    expect(items.every((i) => !i.early)).toBe(true);
    for (const i of items) progress.record({ type: 'answer', key: i.key, correct: false });
    expect(progress.snapshot().dueKeys).toHaveLength(10);
  });
  it('name only the lessons that are left', async () => {
    const progress = await fresh();
    const word = Object.values(drills).flat().flatMap((p) => p.words).find((w) => w.needs?.length === 2)!;
    expect(progress.missingFor(word).map((l) => l.id)).toEqual(word.needs);
    progress.record({ type: 'quiz', lessonId: word.needs![0]!, share: 1 });
    expect(progress.missingFor(word).map((l) => l.id)).toEqual([word.needs![1]]);
  });
});

describe('settings saved by an earlier version', () => {
  const read = (saved: object) => loadSettingsFrom(createMemoryStorage({ settings: saved }), locales);
  it('move to الجر once, and lose the dots', async () => {
    const old = await read({ terms: 'khafd', marks: 'dots', theme: 'dark', locale: 'en', localeChosen: true });
    expect(old).toMatchObject({ terms: 'jarr', theme: 'dark', locale: 'en' });
    expect(old).not.toHaveProperty('marks');
    expect((await read({ ...old, terms: 'khafd' })).terms).toBe('khafd');
  });
});
