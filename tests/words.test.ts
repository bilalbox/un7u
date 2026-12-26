import { beforeEach, describe, expect, it } from 'vitest';
import { getLesson, lessons, loadExplanation } from '../src/content';
import { dueCount, exportProgress, importProgress, resetProgress, saveQuiz, recordOf } from '../src/lib/progress.svelte';
import { bare } from '../src/lib/text';
import exempt from './not-asked.json';
import { clearWords, findWord, isKnown, recordWord, savedWords, vocabulary, wordQuestion, wordsToAsk } from '../src/lib/words.svelte';

/** Words a warm-up asks at most. */
const LIMIT = 12;
/**
 * Names, particles, and rare words of a rule or a quotation: translated where
 * they stand, but not asked. By lesson, without vowel marks.
 */
const notAsked = (id: string) => `${exempt.everywhere} ${(exempt as Record<string, string>)[id] ?? ''}`.split(' ');

const withWarmUp = lessons.filter((l) => vocabulary.some((w) => w.lesson === l.id));
const place = (id: string) => lessons.findIndex((l) => l.id === id);
const word = (id: string) => vocabulary.find((w) => w.id === id)!;

/** Words written with their vowel marks: those of examples and sentences, not of explanations. */
const vowelled = (text: string) =>
  (text.match(/[\u0621-\u0652]+/g) ?? []).filter((w) => (w.match(/[\u064b-\u0650\u0652]/g) ?? []).length >= 2);

describe('word list', () => {
  it('covers every lesson', () => {
    expect(withWarmUp.map((l) => l.id)).toEqual(lessons.map((l) => l.id));
  });
  it('has each word once, with a meaning in both languages', () => {
    expect(new Set(vocabulary.map((w) => w.id)).size).toBe(vocabulary.length);
    const forms = vocabulary.flatMap((w) => [w.text, ...(w.forms ?? [])].map(bare));
    expect(new Set(forms).size).toBe(forms.length);
    for (const w of vocabulary) for (const m of [w.meaning.en, w.meaning.id]) expect(m, w.id).toMatch(/^[a-z][a-z ,’()-]*$/i);
  });
  it('offers one right meaning and three different wrong ones', () => {
    for (const w of vocabulary)
      for (const locale of ['en', 'id'] as const) {
        const { question: q } = wordQuestion(w, locale, '?');
        if (q.type !== 'choice') throw new Error('not a choice');
        expect(new Set([q.correct, ...q.wrong]).size, w.id).toBe(4);
      }
  });
});

describe.each(withWarmUp.map((l) => [l.id, l] as const))('words of %s', (id, lesson) => {
  it(`has at most ${LIMIT} new words`, () => {
    expect(vocabulary.filter((w) => w.lesson === id).length).toBeLessThanOrEqual(LIMIT);
  });
  it('uses only words of the list, none before the lesson that teaches it', async () => {
    // A quoted verse is translated whole; its words are not taught.
    const examples = lesson.examples.filter((e) => !e.source);
    const texts = [JSON.stringify([examples.map((e) => e.words.map((w) => w.text)), lesson.questions])];
    // The Arabic explanations have no warm-up, and may use any word.
    for (const locale of ['en', 'id'] as const) {
      const { content } = await loadExplanation(id, locale);
      // The matn teaches no words: it is quoted with its meaning beside it.
      const { matn, matnNote, ...rest } = content;
      texts.push(JSON.stringify(rest));
    }
    const off = new Set<string>();
    for (const text of vowelled(texts.join(' ').replaceAll('**', ''))) {
      // Isolated endings (ـَيْنِ) are not words.
      if (text.startsWith('ـ') || notAsked(id).includes(bare(text))) continue;
      const w = findWord(text);
      if (!w || place(w.lesson) > place(id)) off.add(text);
    }
    expect([...off]).toEqual([]);
  });
  it('asks no word that the lesson does not use', () => {
    const used = JSON.stringify(lesson).split(/[^\u0621-\u0652]+/).map(findWord);
    expect(vocabulary.filter((w) => w.lesson === id && !used.includes(w)).map((w) => w.id)).toEqual([]);
  });
});

describe('warm-up', () => {
  const first = getLesson('fil-fail')!;
  const second = getLesson('fail-maful')!;
  const ids = (l: typeof first) => wordsToAsk(l, 'id').map((w) => w.id);
  beforeEach(clearWords);

  it('asks the new words only, and none in Arabic', () => {
    expect(wordsToAsk(first, 'id').every((w) => w.lesson === first.id)).toBe(true);
    expect(wordsToAsk(first, 'en').length).toBeGreaterThan(5);
    expect(wordsToAsk(first, 'ar')).toEqual([]);
  });
  it('asks a missed word again in a later lesson that uses it, but not a skipped one', () => {
    expect(ids(second)).not.toContain('talib');
    recordWord(word('talib'), false);
    recordWord(word('haqq'), false);
    expect(ids(second)).toContain('talib');
    expect(ids(second)).not.toContain('haqq');
    expect(ids(getLesson('hal')!)).toContain('talib');
  });
  it('counts a word as known, in every form, once it is answered right', () => {
    const { words } = first.examples[0]!;
    expect(isKnown(first, words[1]!.text)).toBe(false);
    recordWord(word('talib'), true);
    expect(isKnown(first, words[1]!.text)).toBe(true);
    expect(isKnown(second, 'الطَّالِبَ')).toBe(true);
    expect(isKnown(lessons.find((l) => l.unit === 2)!, 'الطَّالِبُ')).toBe(true);
    expect(ids(first)).not.toContain('talib');
  });
});

describe('copy of the progress', () => {
  beforeEach(resetProgress);

  it('includes the words', async () => {
    recordWord(word('talib'), true);
    recordWord(word('bab'), false);
    saveQuiz('fil-fail', 0.9);
    const copy = exportProgress();
    await resetProgress();
    expect(savedWords()).toEqual({});
    expect(await importProgress(copy)).toBe(true);
    expect(savedWords()).toEqual({ talib: 'known', bab: 'missed' });
    expect(recordOf('fil-fail')?.best).toBe(0.9);
  });
  it('keeps answers to questions no longer asked, but does not call them due', async () => {
    const record = (key: string) => ({ key, box: 1, due: 0, seen: 1, right: 1 });
    const keys = ['fil-fail/q1', 'hal/q1', 'hal/q4', 'hal/q12', 'fail/q3', 'fail/e1-1-irab'];
    await importProgress(JSON.stringify({ app: 'nahw', version: 1, questions: keys.map(record), lessons: [] }));
    expect(dueCount()).toBe(4);
    expect(JSON.parse(exportProgress()).questions.length).toBe(keys.length);
  });
  it('still loads when it was made before the warm-up, or has damaged words', async () => {
    const old = { app: 'nahw', version: 1, questions: [{ key: 'fil-fail/q3', box: 3, due: 0, seen: 3, right: 3 }], lessons: [{ key: 'fil-fail', best: 1, step: 0, updated: 1 }] };
    expect(await importProgress(JSON.stringify(old))).toBe(true);
    expect(recordOf('fil-fail')?.best).toBe(1);
    expect(savedWords()).toEqual({});
    expect(await importProgress(JSON.stringify({ ...old, words: { talib: 'x', bab: 'known' } }))).toBe(true);
    expect(savedWords()).toEqual({ bab: 'known' });
  });
});
