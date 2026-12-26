import { describe, expect, it } from 'vitest';
import { drills, getLesson, lessons, loadExplanation } from '../src/content';
import { createAttempt, createQuestionCatalog, type AskedChoice, type Item } from '../src/lib/question';

const seeded = (seed = 1) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
};

const catalog = createQuestionCatalog({ lessons, drills }, { rng: seeded(7) });

describe('Question Attempt', () => {
  it('choice: preserves shuffle slot and re-localizes solution & why across Help Language toggle', async () => {
    const lesson = getLesson('fil-fail')!;
    const en = (await loadExplanation('fil-fail', 'en')).content;
    const ar = (await loadExplanation('fil-fail', 'ar')).content;
    const item = catalog.authored(lesson).find(
      (i): i is Item<AskedChoice> => i.question.type === 'choice' && Boolean(en.questions?.[i.question.id]?.correct),
    )!;
    expect(item).toBeDefined();

    const a = createAttempt(item, { allowSkip: true, rng: seeded(42) });
    const rightSlot = a.options.findIndex((o) => o.correct);
    const wrongSlot = a.options.findIndex((o) => !o.correct);

    // Toggle Help Language mid-question: right option stays at the exact same slot.
    const inEn = a.localize(en);
    expect(inEn.options[rightSlot]!.correct).toBe(true);
    expect(inEn.options[rightSlot]!.text).toBe(en.questions![item.question.id]!.correct);

    // Answer wrong in English, then toggle back to Arabic while viewing the result panel.
    const gradedEn = inEn.pick(wrongSlot);
    expect(gradedEn.result).toMatchObject({
      correct: false,
      skipped: false,
      solution: en.questions![item.question.id]!.correct,
      why: en.why[item.question.id],
    });
    expect(gradedEn.localize(ar).result).toMatchObject({
      correct: false,
      solution: item.question.correct,
      why: ar.why[item.question.id],
    });

    // Skip via "I don't know"
    const skipped = createAttempt(item, { allowSkip: true, rng: seeded(42) }).skip();
    expect(skipped.result).toMatchObject({ correct: false, skipped: true, solution: item.question.correct });
  });

  it('choice (derived irab): suppresses duplicate separate solution explicitly via in-note policy', () => {
    const item = catalog.derived(getLesson('irab')!, { rng: seeded(1) }).find((i) => i.derivedKind === 'irab')!;
    const a = createAttempt(item, { allowSkip: true, rng: seeded(3) });
    if (a.kind !== 'choice') throw new Error('expected choice');
    const wrongSlot = a.options.findIndex((o) => !o.correct);
    const graded = a.pick(wrongSlot);
    expect(graded.result).toMatchObject({ correct: false, solution: null });
    expect(graded.result?.note).toBeTruthy();
  });

  it('find: ignores [about] taps and reveals full harakat after answering', () => {
    const byItem = lessons
      .flatMap((l) => catalog.derived(l, { levelOf: () => 2 }))
      .find((i) => i.derivedKind === 'by')!;
    expect(byItem).toBeDefined();
    const a = createAttempt(byItem);
    if (a.kind !== 'find') throw new Error('expected find');

    const aboutIdx = a.words.findIndex((w) => w.about);
    expect(aboutIdx).toBeGreaterThanOrEqual(0);
    expect(a.pick(aboutIdx)).toBe(a);

    const rightIdx = a.words.findIndex((w) => w.correct);
    const done = a.pick(rightIdx);
    expect(done.result?.correct).toBe(true);
    expect(done.words.map((w) => w.text)).not.toEqual(a.words.map((w) => w.text));
  });

  it('cloze: preserves bank shuffle & partial placements across Help Language switch (fil-fail/q10)', async () => {
    const q10 = catalog.resolve('fil-fail/q10')!;
    const en = (await loadExplanation('fil-fail', 'en')).content;
    const ar = (await loadExplanation('fil-fail', 'ar')).content;

    let a = createAttempt(q10, { rng: seeded(9) });
    if (a.kind !== 'cloze') throw new Error('expected cloze');

    const firstSlot = a.bank.findIndex((c) => c.text === 'من فعل؟');
    a = a.toggleBank(firstSlot);

    // Switch Help Language mid-question: placed slot stays put with translated text.
    const inEn = a.localize(en);
    expect(inEn.bank[firstSlot]!.text).toBe('who did it?');
    expect(inEn.bank[firstSlot]!.used).toBe(true);
    expect(inEn.blanks[0]!.text).toBe('who did it?');
    expect(inEn.blanks[1]!.active).toBe(true);

    // Finish placing & submit in English, then toggle back to Arabic on the result panel.
    const secondSlot = inEn.bank.findIndex((c) => c.text === 'الفاعل');
    const doneEn = inEn.toggleBank(secondSlot).submit();
    expect(doneEn.result?.correct).toBe(true);
    expect(doneEn.localize(ar).result?.answer).toBe('من فعل؟، الفاعل');
  });

  it('type: grades normalized Arabic with خفض/جر equivalence and supports skip', () => {
    const typeItem: Item = {
      key: 'test/t1',
      solutionDisplay: 'separate',
      question: { id: 't1', type: 'type', text: 'الاسم بعد حرف الجر {مخفوض}' },
    };
    let a = createAttempt(typeItem);
    if (a.kind !== 'type') throw new Error('expected type');

    expect(a.canSubmit).toBe(false);
    expect(a.submit()).toBe(a);
    a = a.setInput('  مَجْرُور ');
    expect(a.canSubmit).toBe(true);
    expect(a.submit().result?.correct).toBe(true);

    const skipped = createAttempt(typeItem);
    if (skipped.kind !== 'type') throw new Error('expected type');
    expect(skipped.skip().result).toMatchObject({ correct: false, skipped: true, solution: 'مخفوض' });
  });

  it('label (endings): wraps cursor around, previews vocalized form, and keeps solution inline', () => {
    const endings = catalog.labels(getLesson('hal')!).find((i) => i.question.kind === 'endings')!;
    let a = createAttempt(endings);
    const asked = a.words.filter((w) => w.asked);
    expect(asked.length).toBeGreaterThanOrEqual(2);

    // Jump to second asked word, assign سكون -> cursor wraps back to first asked word.
    a = a.selectWord(asked[1]!.index).assign('سكون');
    const firstWord = a.words[asked[0]!.index]!;
    const secondWord = a.words[asked[1]!.index]!;
    expect(firstWord.asked && firstWord.active).toBe(true);
    expect(secondWord.asked && secondWord.shownText).toContain('\u0652');
    expect(a.options[0]!.mark).toBe('ـ\u064f');

    // Fill all asked words wrong -> solution is null ('inline') and shownText reveals true answer form.
    for (const w of asked) {
      const wrong = w.answer === 'ضمة' ? 'كسرة' : 'ضمة';
      a = a.selectWord(w.index).assign(wrong);
    }
    const graded = a.submit();
    expect(graded.result).toMatchObject({ correct: false, solution: null });
    expect(graded.words.filter((w) => w.asked).every((w) => w.state === 'wrong')).toBe(true);
  });

  it('enumerates active keys exactly matching resolvable items', () => {
    expect(catalog.isActiveKey('fil-fail/q1')).toBe(false);
    expect(catalog.isActiveKey('hal/e1-endings')).toBe(true);
    expect(catalog.resolve('hal/e1-endings')?.key).toBe('hal/e1-endings');
    const firstDrillKey = catalog.drillKeysForLesson('hal')[0]!;
    expect(catalog.isActiveKey(firstDrillKey)).toBe(true);
    expect(catalog.resolve(firstDrillKey)?.key).toBe(firstDrillKey);
  });
});
