import { describe, expect, it } from 'vitest';
import { loadExplanation } from '../src/content';
import { appCurriculum } from '../src/lib/curriculum';
import { openLearnerProgress } from '../src/lib/progress';
import { bare } from '../src/lib/text';
import exempt from './not-asked.json';
import {
  filterWords,
  findWord,
  isKnown,
  REVIEW_WORD_LIMIT,
  scopedVocabulary,
  vocabulary,
  vocabularyOverview,
  wordsToAsk,
  wordsToReview,
} from '../src/lib/words';

const { catalog, getLesson, lessons } = appCurriculum;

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
        const { question: q } = catalog.wordItem(w, locale);
        if (q.type !== 'choice') throw new Error('not a choice');
        expect(new Set([q.correct, ...q.wrong]).size, w.id).toBe(4);
      }
  });
  it('offers no wrong meaning that shares a sense with the right one', () => {
    const senses = (meaning: string) => meaning.replace(/\([^)]*\)/g, '').split(',').map((s) => s.trim().toLowerCase());
    const off = new Set<string>();
    for (const w of vocabulary)
      for (const locale of ['en', 'id'] as const)
        for (let i = 0; i < 40; i++) {
          const { question: q } = catalog.wordItem(w, locale);
          if (q.type !== 'choice') throw new Error('not a choice');
          const right = senses(q.correct);
          for (const wrong of q.wrong)
            if (senses(wrong).some((s) => right.includes(s))) off.add(`${w.id}: ${q.correct} / ${wrong}`);
        }
    expect([...off]).toEqual([]);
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
  const fresh = () => openLearnerProgress({ curriculum: appCurriculum });

  it('asks the new words only, and none in Arabic', async () => {
    const progress = await fresh();
    const states = progress.snapshot().words;
    expect(wordsToAsk(first, 'id', states).every((w) => w.lesson === first.id)).toBe(true);
    expect(wordsToAsk(first, 'en', states).length).toBeGreaterThan(5);
    expect(wordsToAsk(first, 'ar', states)).toEqual([]);
  });
  it('asks a missed word again in a later lesson that uses it, but not a skipped one', async () => {
    const progress = await fresh();
    const ids = (l: typeof first) => wordsToAsk(l, 'id', progress.snapshot().words).map((w) => w.id);
    expect(ids(second)).not.toContain('talib');
    progress.record({ type: 'word', wordId: word('talib').id, correct: false });
    progress.record({ type: 'word', wordId: word('haqq').id, correct: false });
    expect(ids(second)).toContain('talib');
    expect(ids(second)).not.toContain('haqq');
    expect(ids(getLesson('hal')!)).toContain('talib');
  });
  it('counts a word as known, in every form, once it is answered right', async () => {
    const progress = await fresh();
    const { words } = first.examples[0]!;
    expect(isKnown(first, words[1]!.text, progress.snapshot().words)).toBe(false);
    progress.record({ type: 'word', wordId: word('talib').id, correct: true });
    const states = progress.snapshot().words;
    expect(isKnown(first, words[1]!.text, states)).toBe(true);
    expect(isKnown(second, 'الطَّالِبَ', states)).toBe(true);
    expect(isKnown(lessons.find((l) => l.unit === 2)!, 'الطَّالِبُ', states)).toBe(true);
    expect(wordsToAsk(first, 'id', states).map((w) => w.id)).not.toContain('talib');
  });
});

describe('copy of the progress', () => {
  const fresh = () => openLearnerProgress({ curriculum: appCurriculum });

  it('includes the words and hints', async () => {
    const progress = await fresh();
    progress.record({ type: 'word', wordId: word('talib').id, correct: true });
    progress.record({ type: 'word', wordId: word('bab').id, correct: false });
    progress.record({ type: 'hint', hint: 'choice' });
    progress.record({ type: 'quiz', lessonId: 'fil-fail', share: 0.9 });
    const copy = progress.exportBackup();
    await progress.reset();
    expect(progress.snapshot().words.size).toBe(0);
    expect(progress.snapshot().hints.size).toBe(0);
    expect(await progress.importBackup(copy)).toBe(true);
    expect(Object.fromEntries(progress.snapshot().words)).toEqual({ talib: 'known', bab: 'missed' });
    expect(progress.snapshot().hints.has('choice')).toBe(true);
    expect(progress.snapshot().lessons.get('fil-fail')?.best).toBe(0.9);
  });
  it('keeps answers to questions no longer asked, but does not call them due', async () => {
    const progress = await fresh();
    const record = (key: string) => ({ key, box: 1, due: 0, seen: 1, right: 1 });
    const keys = ['fil-fail/q1', 'hal/q1', 'hal/q4', 'hal/q12', 'fail/q3', 'fail/e1-1-irab'];
    await progress.importBackup(JSON.stringify({ app: 'nahw', version: 1, questions: keys.map(record), lessons: [] }));
    expect(progress.snapshot().dueKeys).toHaveLength(4);
    expect(JSON.parse(progress.exportBackup()).questions.length).toBe(keys.length);
  });
  it('still loads when it was made before the warm-up, or has damaged words', async () => {
    const progress = await fresh();
    const old = { app: 'nahw', version: 1, questions: [{ key: 'fil-fail/q3', box: 3, due: 0, seen: 3, right: 3 }], lessons: [{ key: 'fil-fail', best: 1, step: 0, updated: 1 }] };
    expect(await progress.importBackup(JSON.stringify(old))).toBe(true);
    expect(progress.snapshot().lessons.get('fil-fail')?.best).toBe(1);
    expect(progress.snapshot().words.size).toBe(0);
    expect(await progress.importBackup(JSON.stringify({ ...old, words: { talib: 'x', bab: 'known' } }))).toBe(true);
    expect(Object.fromEntries(progress.snapshot().words)).toEqual({ bab: 'known' });
  });
});

describe('vocabulary review helpers', () => {
  const first = getLesson('fil-fail')!;
  const second = getLesson('fail-maful')!;
  const fresh = () => openLearnerProgress({ curriculum: appCurriculum });

  it('scopes vocabulary to visited lessons unioned with already recorded words', async () => {
    const progress = await fresh();
    expect(scopedVocabulary(progress.snapshot().lessons, progress.snapshot().words)).toEqual([]);

    progress.record({ type: 'step', lessonId: first.id, step: 0 });
    const afterVisit = scopedVocabulary(progress.snapshot().lessons, progress.snapshot().words);
    expect(afterVisit.length).toBeGreaterThan(0);
    expect(afterVisit.every((w) => w.lesson === first.id)).toBe(true);

    const unvisitedWord = vocabulary.find((w) => w.lesson === second.id)!;
    progress.record({ type: 'word', wordId: unvisitedWord.id, correct: false });
    const afterRecord = scopedVocabulary(progress.snapshot().lessons, progress.snapshot().words);
    expect(afterRecord.map((w) => w.id)).toContain(unvisitedWord.id);
  });

  it('filters scoped words into missed, unseen, known, and all', async () => {
    const progress = await fresh();
    progress.record({ type: 'step', lessonId: first.id, step: 0 });
    const firstWords = vocabulary.filter((w) => w.lesson === first.id);
    const [missedWord, knownWord] = [firstWords[0]!, firstWords[1]!];
    progress.record({ type: 'word', wordId: missedWord.id, correct: false });
    progress.record({ type: 'word', wordId: knownWord.id, correct: true });

    const snap = progress.snapshot();
    const pool = scopedVocabulary(snap.lessons, snap.words);
    expect(filterWords(pool, snap.words, 'all').length).toBe(firstWords.length);
    expect(filterWords(pool, snap.words, 'missed').map((w) => w.id)).toEqual([missedWord.id]);
    expect(filterWords(pool, snap.words, 'known').map((w) => w.id)).toEqual([knownWord.id]);
    const unseen = filterWords(pool, snap.words, 'unseen');
    expect(unseen.length).toBe(firstWords.length - 2);
    expect(unseen.every((w) => w.id !== missedWord.id && w.id !== knownWord.id)).toBe(true);
  });

  it('returns [] in Arabic, prioritizes missed before unseen, excludes known, and caps at 12', async () => {
    const progress = await fresh();
    progress.record({ type: 'step', lessonId: first.id, step: 0 });
    progress.record({ type: 'step', lessonId: second.id, step: 0 });

    const firstWords = vocabulary.filter((w) => w.lesson === first.id);
    const secondWords = vocabulary.filter((w) => w.lesson === second.id);
    const knownWord = firstWords[0]!;
    const missedLater = secondWords[secondWords.length - 1]!;
    progress.record({ type: 'word', wordId: knownWord.id, correct: true });
    progress.record({ type: 'word', wordId: missedLater.id, correct: false });

    const snap = progress.snapshot();
    expect(wordsToReview('ar', snap.lessons, snap.words)).toEqual([]);

    const batch = wordsToReview('en', snap.lessons, snap.words);
    expect(batch.length).toBe(REVIEW_WORD_LIMIT);
    expect(batch[0]?.id).toBe(missedLater.id);
    expect(batch.map((w) => w.id)).not.toContain(knownWord.id);
  });

  it('builds 4 unique choices for a single dead-end Unit 9 word in en and id', () => {
    const deadEnd = word('amal2');
    expect(deadEnd.lesson).toBe('adawat-idha');
    expect(getLesson(deadEnd.lesson)?.unit).toBe(9);
    for (const locale of ['en', 'id'] as const) {
      const { question: q } = catalog.wordItem(deadEnd, locale);
      if (q.type !== 'choice') throw new Error('not a choice');
      expect(new Set([q.correct, ...q.wrong]).size).toBe(4);
    }
  });

  it('computes single-pass vocabularyOverview with consistent availability, counts, and default filter', async () => {
    const progress = await fresh();
    const emptySnap = progress.snapshot();
    expect(vocabularyOverview('en', emptySnap.lessons, emptySnap.words).available).toBe(false);
    expect(vocabularyOverview('ar', emptySnap.lessons, emptySnap.words).available).toBe(false);

    progress.record({ type: 'step', lessonId: first.id, step: 0 });
    const firstWords = vocabulary.filter((w) => w.lesson === first.id);
    const unseenOverview = vocabularyOverview('en', progress.snapshot().lessons, progress.snapshot().words);
    expect(unseenOverview.available).toBe(true);
    expect(unseenOverview.locale).toBe('en');
    expect(unseenOverview.defaultFilter).toBe('unseen');
    expect(unseenOverview.counts).toEqual({
      missed: 0,
      unseen: firstWords.length,
      known: 0,
      all: firstWords.length,
    });

    progress.record({ type: 'word', wordId: firstWords[0]!.id, correct: false });
    const missedOverview = vocabularyOverview('en', progress.snapshot().lessons, progress.snapshot().words);
    expect(missedOverview.defaultFilter).toBe('missed');
    expect(missedOverview.counts.missed).toBe(1);
    expect(missedOverview.wordsFor('missed').map((w) => w.id)).toEqual([firstWords[0]!.id]);
    expect(missedOverview.reviewBatch[0]?.id).toBe(firstWords[0]!.id);

    // Mark every word in the pool known -> defaultFilter falls back to 'all' and reviewBatch is empty
    for (const w of firstWords) progress.record({ type: 'word', wordId: w.id, correct: true });
    const allKnown = vocabularyOverview('en', progress.snapshot().lessons, progress.snapshot().words);
    expect(allKnown.defaultFilter).toBe('all');
    expect(allKnown.reviewBatch).toEqual([]);
    expect(allKnown.counts.known).toBe(firstWords.length);
  });
});
