import { describe, expect, it } from 'vitest';
import { appCurriculum } from '../src/lib/curriculum';
import { createLessonStudy } from '../src/lib/lesson';
import {
  NUMBER_DRILLS,
  NUMBERS_LESSON_ID,
  createNumberAuditAttempt,
  createNumberBuildAttempt,
  numberKey,
  type NumberAttempt,
} from '../src/lib/number-attempt';
import { NUMBER_NOUNS, composeNumber, numberRange, type CaseState } from '../src/lib/numbers';
import { createNumberSession, numberDrillOverview } from '../src/lib/number-session';
import { createClock, openLearnerProgress } from '../src/lib/progress';
import { createAttempt } from '../src/lib/question';
import { openPracticeSession } from '../src/lib/session';
import { cleanRounds } from '../src/lib/spot-error';
import { createMemoryStorage } from '../src/lib/storage';
import { loadExplanation } from '../src/content';

const noun = (id: string) => NUMBER_NOUNS.find((n) => n.id === id)!;
const fixedRng = () => 0.1;

describe('composeNumber grammar accuracy', () => {
  it.each([
    ['1 cat nasb', { value: 1, noun: noun('cat'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ قِطَّةً وَاحِدَةً'],
    ['2 books raf', { value: 2, noun: noun('book'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ كِتَابَانِ اثْنَانِ'],
    ['3 cats raf', { value: 3, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثُ قِطَطٍ'],
    ['3 days trap raf', { value: 3, noun: noun('day'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثَةُ أَيَّامٍ'],
    ['3 pounds trap raf', { value: 3, noun: noun('pound'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثَةُ جُنَيْهَاتٍ'],
    ['8 nights trap khafd', { value: 8, noun: noun('night'), state: 'khafd', mode: 'cardinal', order: 'descending' }, 'فِي ثَمَانِي لَيَالٍ'],
    ['10 books nasb', { value: 10, noun: noun('book'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ عَشَرَةَ كُتُبٍ'],
    ['10 cats raf', { value: 10, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ عَشْرُ قِطَطٍ'],
    ['12 cats raf', { value: 12, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ اثْنَتَا عَشْرَةَ قِطَّةً'],
    ['12 books nasb', { value: 12, noun: noun('book'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ اثْنَيْ عَشَرَ كِتَابًا'],
    ['17 books nasb', { value: 17, noun: noun('book'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ سَبْعَةَ عَشَرَ كِتَابًا'],
    ['28 cats raf', { value: 28, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَمَانٍ وَعِشْرُونَ قِطَّةً'],
    ['28 cats nasb', { value: 28, noun: noun('cat'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ ثَمَانِيًا وَعِشْرِينَ قِطَّةً'],
    ['300 dirhams raf', { value: 300, noun: noun('dirham'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ ثَلَاثُمِئَةِ دِرْهَمٍ'],
    ['1001 cats raf', { value: 1001, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ أَلْفُ قِطَّةٍ وَقِطَّةٌ وَاحِدَةٌ'],
    ['1002 cats nasb', { value: 1002, noun: noun('cat'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ أَلْفَ قِطَّةٍ وَقِطَّتَيْنِ'],
    ['1417 cats descending', { value: 1417, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ أَلْفٌ وَأَرْبَعُمِئَةٍ وَسَبْعَ عَشْرَةَ قِطَّةً'],
    ['1417 cats ascending', { value: 1417, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'ascending' }, 'هُنَاكَ سَبْعَ عَشْرَةَ وَأَرْبَعُمِئَةٍ وَأَلْفُ قِطَّةٍ'],
    ['year 1417 sana', { value: 1417, noun: noun('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' }, 'فِي سَنَةِ أَلْفٍ وَأَرْبَعِمِئَةٍ وَسَبْعَ عَشْرَةَ'],
    ['year 1417 aam', { value: 1417, noun: noun('book'), state: 'khafd', mode: 'year-aam', order: 'descending' }, 'فِي عَامِ أَلْفٍ وَأَرْبَعِمِئَةٍ وَسَبْعَةَ عَشَرَ'],
    ['year 2026 sana', { value: 2026, noun: noun('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' }, 'فِي سَنَةِ أَلْفَيْنِ وَسِتٍّ وَعِشْرِينَ'],
    ['year 2026 aam', { value: 2026, noun: noun('book'), state: 'khafd', mode: 'year-aam', order: 'descending' }, 'فِي عَامِ أَلْفَيْنِ وَسِتَّةٍ وَعِشْرِينَ'],
    ['1st cat raf', { value: 1, noun: noun('cat'), state: 'raf', mode: 'ordinal', order: 'descending' }, 'هٰذِهِ القِطَّةُ الأُولَى'],
    ['17th book raf', { value: 17, noun: noun('book'), state: 'raf', mode: 'ordinal', order: 'descending' }, 'هٰذَا الكِتَابُ السَّابِعَ عَشَرَ'],
    ['22nd book khafd', { value: 22, noun: noun('book'), state: 'khafd', mode: 'ordinal', order: 'descending' }, 'فِي الكِتَابِ الثَّانِي وَالعِشْرِينَ'],
    ['11,000 cats', { value: 11_000, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ أَحَدَ عَشَرَ أَلْفَ قِطَّةٍ'],
    ['17,417 cats ascending', { value: 17_417, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'ascending' }, 'هُنَاكَ سَبْعَ عَشْرَةَ وَأَرْبَعُمِئَةٍ وَسَبْعَةَ عَشَرَ أَلْفَ قِطَّةٍ'],
    ['101,000 cats', { value: 101_000, noun: noun('cat'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ مِئَةُ أَلْفٍ وَأَلْفُ قِطَّةٍ'],
    ['102,000 books nasb', { value: 102_000, noun: noun('book'), state: 'nasb', mode: 'cardinal', order: 'descending' }, 'رَأَيْتُ مِئَةَ أَلْفٍ وَأَلْفَيْ كِتَابٍ'],
    ['103,000 days', { value: 103_000, noun: noun('day'), state: 'khafd', mode: 'cardinal', order: 'descending' }, 'فِي مِئَةٍ وَثَلَاثَةِ آلَافِ يَوْمٍ'],
    ['103,005 books', { value: 103_005, noun: noun('book'), state: 'raf', mode: 'cardinal', order: 'descending' }, 'هُنَاكَ مِئَةٌ وَثَلَاثَةُ آلَافٍ وَخَمْسَةُ كُتُبٍ'],
    ['year 100,000', { value: 100_000, noun: noun('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' }, 'فِي سَنَةِ مِئَةِ أَلْفٍ'],
    ['year 200,000', { value: 200_000, noun: noun('cat'), state: 'khafd', mode: 'year-aam', order: 'descending' }, 'فِي عَامِ مِئَتَيْ أَلْفٍ'],
    ['33rd night', { value: 33, noun: noun('night'), state: 'raf', mode: 'ordinal', order: 'descending' }, 'هٰذِهِ اللَّيْلَةُ الثَّالِثَةُ وَالثَّلَاثُونَ'],
  ] as const)('composes %s accurately without Basran جر', (_, spec, expected) => {
    const out = composeNumber(spec);
    expect(out.fullText).toBe(expected);
    for (const tok of out.tokens) {
      expect(tok.irab).not.toContain('جر');
    }
  });
});

describe('composeNumber signs and choices', () => {
  const STATES: readonly CaseState[] = ['raf', 'nasb', 'khafd'];
  const values = [...Array.from({ length: 1100 }, (_, i) => i), 1417, 2008, 2022, 2026, 3000, 8000, 10_000, 17_417, 23_456, 101_000, 102_000, 103_000, 108_008, 117_417, 200_000, 808_808, 999_999];
  // Only what differs: a year has its own noun and case, an ordinal ends at 99, and below 100 there is one order.
  const orders = (value: number) => (value > 100 ? (['descending', 'ascending'] as const) : (['descending'] as const));
  const composed = values.flatMap((value) => [
    ...NUMBER_NOUNS.flatMap((n) =>
      STATES.flatMap((state) => [
        ...orders(value).map((order) => composeNumber({ value, noun: n, state, mode: 'cardinal', order })),
        ...(value > 0 && value < 100 ? [composeNumber({ value, noun: n, state, mode: 'ordinal', order: 'descending' })] : []),
      ]),
    ),
    ...(['year-sana', 'year-aam'] as const).flatMap((mode) =>
      orders(value).map((order) => composeNumber({ value, noun: noun('cat'), state: 'khafd', mode, order })),
    ),
  ]);

  /** What a word must look like to have the sign that is claimed for it. */
  const SHOWS: readonly (readonly [claim: RegExp, word: RegExp])[] = [
    [/^الضمة الظاهرة/, /[\u064f\u064c](مِئَة[\u0650\u064d])?$/],
    [/^الفتحة (الظاهرة|لأنه)/, /(\u064e(مِئَة[\u0650\u064d])?|\u064b\u0627?)$/],
    [/^الكسرة الظاهرة/, /[\u0650\u064d](مِئَة[\u0650\u064d])?$/],
    [/^(الضمة|الكسرة) المقدرة على الياء المحذوفة/, /\u064d$/],
    [/^(الضمة|الكسرة) المقدرة على الياء(?! المحذوفة)/, /ي(مِئَة[\u0650\u064d])?$/],
    [/المقدرة على الألف/, /ى$/],
    [/^الفتحة المقدرة على الياء المحذوفة/, /\u064d$/],
    [/^الألف/, /ا(نِ)?$/],
    [/^الياء/, /ي[\u0652]?(نِ|نَ)?$/],
    [/^الواو/, /ونَ$/],
  ];

  it('names for every number a sign that its word shows', () => {
    let checked = 0;
    const wrong = new Set<string>();
    for (const { tokens } of composed) {
      for (const tok of tokens) {
        // «ثَلَاثٌ وَعِشْرُونَ» has a sign for each half; elsewhere the sign is that of the first word.
        const isPair = /-conj-/.test(tok.id) || (/-ordinal$/.test(tok.id) && tok.text.includes(' وَ'));
        const halves = isPair ? tok.irab.split('، و' + tok.text.split(' وَ')[1] + ':') : [tok.irab];
        const words = isPair ? tok.text.split(' وَ') : [tok.text.split(' ')[0]!];
        halves.forEach((irab, i) => {
          const claim = /وعلامة (?:رفعه|نصبه|خفضه) (.+)/.exec(irab)?.[1];
          if (!claim) {
            if (!tok.built) wrong.add(`${words[i]} — no sign`);
            return;
          }
          checked++;
          const rule = SHOWS.find(([c]) => c.test(claim));
          if (!rule || !rule[1].test(words[i]!)) wrong.add(`${words[i]} — ${claim}`);
        });
      }
    }
    expect([...wrong]).toEqual([]);
    expect(checked).toBeGreaterThan(10_000);
  });

  it('offers only real, distinct choices, and names no state twice', () => {
    const bad = new Set<string>();
    for (const { spec, tokens, fullText } of composed) {
      if (/وَوَ(?!احِد)|undefined/.test(fullText)) bad.add(fullText);
      for (const tok of tokens) {
        if (/undefined|null/.test([tok.text, tok.irab, ...tok.contrasts].join(' '))) bad.add(`${spec.value} ${tok.contrasts.join(' / ')}`);
        if (new Set(tok.contrasts).size !== tok.contrasts.length) bad.add(`${spec.value} twice: ${tok.contrasts.join(' / ')}`);
        if (/مخفوض مخفوض/.test(tok.irab)) bad.add(tok.irab);
      }
    }
    expect([...bad].slice(0, 10)).toEqual([]);
  });

  it('words ordinals only as far as it can, and says so', () => {
    expect(numberRange('ordinal')).toEqual({ min: 1, max: 99 });
    const at = (value: number) => composeNumber({ value, noun: noun('book'), state: 'raf', mode: 'ordinal', order: 'descending' });
    expect(at(1417).spec.value).toBe(99);
    expect(at(1417).fullText).toBe(at(99).fullText);
  });

  it('gives diptote plurals and hidden endings their own signs', () => {
    const irabOf = (value: number, id: string, state: CaseState, at: number) =>
      composeNumber({ value, noun: noun(id), state, mode: 'cardinal', order: 'descending' }).tokens[at]!.irab;
    expect(irabOf(3, 'dirham', 'raf', 1)).toContain('وعلامة خفضه الفتحة لأنه لا ينصرف');
    expect(irabOf(8, 'night', 'khafd', 1)).toContain('وعلامة خفضه الفتحة المقدرة على الياء المحذوفة');
    expect(irabOf(22, 'cat', 'raf', 0)).toContain('وعلامة رفعه الألف');
    expect(irabOf(28, 'cat', 'raf', 0)).toContain('وعلامة رفعه الضمة المقدرة على الياء المحذوفة');
    expect(irabOf(8, 'night', 'khafd', 0)).toMatch(/^اسم مخفوض، وعلامة خفضه/);
  });
});

describe('NUMBER_DRILLS and attempt state machines', () => {
  it('has unique stable preset IDs and valid build/audit attempts', () => {
    expect(new Set(NUMBER_DRILLS.map((p) => p.id)).size).toBe(NUMBER_DRILLS.length);
    for (const preset of NUMBER_DRILLS) {
      expect(createNumberBuildAttempt(preset).choices.length).toBeGreaterThanOrEqual(2);
      const faulty = createNumberAuditAttempt(preset);
      expect(faulty.hasError).toBe(true);
      expect(faulty.tokens.filter((t) => t.wrong && t.shown !== t.right)).toHaveLength(1);
      expect(createNumberAuditAttempt(preset, { clean: true }).tokens.some((t) => t.wrong)).toBe(false);
    }
  });

  it('tracks soft-bounce misses and inspect toggles in NumberBuildAttempt', () => {
    const preset = NUMBER_DRILLS.find((p) => p.id === 'p17')!; // 1417 cats desc
    let a = createNumberBuildAttempt(preset);
    const wrong = a.choices.find((c) => c !== a.composed.tokens[a.slotPos]!.text)!;
    const miss = a.pick(wrong);
    expect(miss.hit).toBe(false);
    expect(miss.next.missed).toBe(true);
    expect(miss.next.choices).toEqual(a.choices); // a miss does not move the choices
    a = miss.next;

    while (!a.finished) {
      a = a.pick(a.composed.tokens[a.slotPos]!.text).next;
    }
    expect(a.finished).toBe(true);
    expect(a.missed).toBe(true);
    expect(a.inspect(0).inspectIndex).toBe(0);
    expect(a.inspect(0).inspect(0).inspectIndex).toBe(-1);
  });

  it('handles mutated hits and clean rounds in NumberAuditAttempt', () => {
    const preset = NUMBER_DRILLS.find((p) => p.id === 'p03')!; // 3 cats
    let a = createNumberAuditAttempt(preset);
    expect(a.hasError).toBe(true);
    const badAll = a.tapAllRight();
    expect(badAll.hit).toBe(false);
    expect(badAll.next.wrongAllRight).toBe(true);
    a = badAll.next;
    const wrongIdx = a.tokens.findIndex((t) => t.wrong);
    const hit = a.tapToken(wrongIdx);
    expect(hit.hit).toBe(true);
    expect(hit.next.resolved).toBe(true);
    expect(hit.next.missed).toBe(true);

    const clean = createNumberAuditAttempt(preset, { clean: true });
    expect(clean.hasError).toBe(false);
    const ok = clean.tapAllRight();
    expect(ok.hit).toBe(true);
  });
});

describe('createNumberSession & adad lesson composer step', () => {
  const solveClean = (attempt: NumberAttempt): NumberAttempt => {
    if (attempt.kind === 'build') {
      let cur = attempt;
      while (!cur.finished) cur = cur.pick(cur.composed.tokens[cur.slotPos]!.text).next;
      return cur;
    }
    if (!attempt.hasError) return attempt.tapAllRight().next;
    const idx = attempt.tokens.findIndex((t) => t.wrong);
    return attempt.tapToken(idx).next;
  };

  it('alternates build and audit items, records #drill-numbers, and keeps free mode safe', async () => {
    const clock = createClock(Date.UTC(2026, 0, 1));
    const progress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
      clock: clock.now,
    });

    expect(numberDrillOverview(progress).unlocked).toBe(false);

    // Free mode records zero progress.
    let free = createNumberSession({ mode: 'free', progress, rng: fixedRng });
    expect(free.queue.queue.map((e) => e.kind)).toEqual([
      'build', 'audit', 'build', 'audit', 'build', 'audit', 'build', 'audit', 'build', 'audit',
    ]);
    free = free.commit(solveClean(free.attempt!)).advance();
    expect(progress.question(numberKey(NUMBER_DRILLS[0]!.id)).seen).toBe(0);

    progress.record({ type: 'quiz', lessonId: NUMBERS_LESSON_ID, share: 1 });
    expect(numberDrillOverview(progress).unlocked).toBe(true);
    let drill = createNumberSession({ mode: 'drill', progress });
    for (let i = 0; i < 10; i++) drill = drill.commit(solveClean(drill.attempt!)).advance();
    expect(drill.queue.done).toBe(true);
    expect(numberDrillOverview(progress).answered).toBe(10);
    expect(progress.snapshot().lessons.get(NUMBERS_LESSON_ID)!.mastery).toBeGreaterThan(0);
  });

  it('has a clean Spot Error in every session, at no fixed place', async () => {
    const progress = await openLearnerProgress({ storage: createMemoryStorage(), curriculum: appCurriculum });
    const cleanAt = new Set<number>();
    const wrongAt = new Set<number>();
    for (let run = 0; run < 200; run++) {
      const { queue } = createNumberSession({ mode: 'free', progress });
      const audits = queue.queue.filter((e) => e.kind === 'audit');
      expect(audits.filter((e) => e.clean)).toHaveLength(1);
      cleanAt.add(audits.findIndex((e) => e.clean));
      wrongAt.add(createNumberAuditAttempt(NUMBER_DRILLS[2]!).tokens.findIndex((t) => t.wrong));
    }
    expect(cleanAt.size).toBe(5);
    expect(wrongAt).toEqual(new Set([0, 1]));
    expect(cleanRounds(0, Math.random)).toEqual([]);
  });

  it('asks the written questions and numbers in the adad quiz, brings both back in review, and can be mastered', async () => {
    const clock = createClock(Date.UTC(2026, 0, 1));
    const progress = await openLearnerProgress({ storage: createMemoryStorage(), curriculum: appCurriculum, clock: clock.now });
    const lesson = appCurriculum.getLesson(NUMBERS_LESSON_ID)!;
    const deps = { progress, harakat: 'fade', locales: ['ar'] } as const;

    let quiz = await openPracticeSession({ kind: 'lesson', lesson }, deps);
    const keys = quiz.queue.queue.map((i) => i.key);
    for (const q of lesson.questions) expect(keys).toContain(`adad/${q.id}`);
    const numbers = quiz.queue.queue.filter((i) => i.question.type === 'number');
    expect(numbers).toHaveLength(5);
    // The cards teach neither ordinals nor 1,001.
    expect(numbers.some((i) => ['num/p16', 'num/p22', 'num/p23', 'num/p24'].includes(i.key))).toBe(false);

    for (let i = quiz.queue.total; i > 0; i--) {
      const attempt = createAttempt(quiz.queue.current!);
      if (attempt.kind === 'number') {
        expect(attempt.result).toBeNull();
        const solved = attempt.update(solveClean(attempt.number));
        expect(solved.result).toMatchObject({ correct: true });
        expect(solved.result!.note).toContain('**');
      }
      quiz = quiz.answer(true).advance();
    }
    expect(quiz.queue.done).toBe(true);
    expect(quiz.passed).toBe(true);
    expect(progress.snapshot().lessons.get(NUMBERS_LESSON_ID)!.done).toBe(true);

    clock.advanceDays(3);
    const { dueKeys } = progress.snapshot();
    expect(dueKeys).toContain(numbers[0]!.key);
    for (const i of numbers) expect(appCurriculum.catalog.resolve(i.key)?.key).toBe(i.key);

    for (const key of [...appCurriculum.authoredKeys(NUMBERS_LESSON_ID), ...appCurriculum.drillKeysForLesson(NUMBERS_LESSON_ID)]) {
      for (let day = 0; day < 4; day++) {
        progress.record({ type: 'answer', key, correct: true });
        clock.advanceDays(40);
      }
    }
    expect(progress.snapshot().lessons.get(NUMBERS_LESSON_ID)).toMatchObject({ mastery: 1, status: 'mastered' });
  });

  it('counts a missed number as wrong even once it is put right', () => {
    const item = appCurriculum.catalog.resolve('num/p03')!;
    let attempt = createAttempt(item);
    if (attempt.kind !== 'number' || attempt.number.kind !== 'build') throw new Error('not a number to build');
    const wrong = attempt.number.choices.find((c) => c !== 'ثَلَاثُ')!;
    attempt = attempt.update(attempt.number.pick(wrong).next);
    expect(attempt.answered).toBe(false);
    attempt = attempt.update(solveClean(attempt.number));
    expect(attempt.result?.correct).toBe(false);
  });

  it('includes the interactive composer step right before summary in the adad lesson', async () => {
    const progress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
    });
    const lesson = appCurriculum.getLesson(NUMBERS_LESSON_ID)!;
    const explained = await loadExplanation(NUMBERS_LESSON_ID, 'en');
    const study = createLessonStudy(lesson, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: false,
    });
    const intro = study.view(explained, 'khafd');
    const composerAt = intro.total - 2;
    let cur = study;
    while (cur.step < composerAt) cur = cur.next(intro.total);
    expect(cur.view(explained, 'khafd').current.kind).toBe('composer');
    expect(cur.next(intro.total).view(explained, 'khafd').current.kind).toBe('summary');
  });
});
