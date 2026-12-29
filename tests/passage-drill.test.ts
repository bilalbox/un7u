import { describe, expect, it } from 'vitest';
import { drills } from '../src/content';
import type { Collection } from '../src/content/types';
import { appCurriculum } from '../src/lib/curriculum';
import {
  SIGN_BY_STATUS,
  STATUS_LABELS,
  createAuditAttempt,
  createPassageDrillSession,
  createTapeAttempt,
  parsePassage,
  passageScore,
  planAudits,
  type AuditField,
} from '../src/lib/passage-drill';
import { ROLE_GROUPS } from '../src/lib/question/builders';
import { createClock, openLearnerProgress } from '../src/lib/progress';
import { createMemoryStorage } from '../src/lib/storage';

const fixedRng = () => 0.1;

describe('passage-drill corpus invariants', () => {
  const collections: readonly Collection[] = ['quran', 'hadith', 'hikam'];

  it('parses 894/895 askable words across all 262 passages and skips q20-17[1] safely', () => {
    let passages = 0;
    let askable = 0;
    const skipped: string[] = [];

    for (const collection of collections) {
      for (const passage of drills[collection]) {
        passages++;
        const parsed = parsePassage(collection, passage);
        for (const w of parsed.words) {
          if (w.raw.role && !w.askable) skipped.push(`${passage.id}/${w.index}`);
          if (w.askable) {
            askable++;
            const pad = SIGN_BY_STATUS[w.status!];
            expect(pad.some((o) => o.value === w.mark)).toBe(true);
            expect(w.roleShort).toBeTruthy();
          }
        }
      }
    }

    expect(passages).toBe(262);
    expect(askable).toBe(894);
    expect(skipped).toEqual(['q20-17/1']);
  });

  it('never produces a no-op Spot Error mutation across any passage word or field', () => {
    for (const collection of collections) {
      for (const passage of drills[collection]) {
        const parsed = parsePassage(collection, passage);
        if (!parsed.askedIndices.length) continue;

        for (const wordIndex of parsed.askedIndices) for (const field of ['role', 'status', 'mark'] as const) {
          const audit = createAuditAttempt(parsed, { wordIndex, field }, 1);
          expect(audit.hasError).toBe(true);
          const mutated = audit.rows.filter((row) =>
            row.chips.some((chip) => {
              const w = parsed.words[row.wordIndex]!;
              if (chip.field === 'role') return chip.label !== w.roleShort;
              if (chip.field === 'status') return chip.label !== STATUS_LABELS[w.status!];
              return chip.label !== w.mark;
            }),
          );
          expect(mutated).toHaveLength(1);
        }
      }
    }
  });

  it('never counts as an error what is too close to call', () => {
    const shortOf = new Map<string, string>();
    for (const collection of collections)
      for (const passage of drills[collection])
        for (const w of parsePassage(collection, passage).words) if (w.roleRaw) shortOf.set(w.roleShort!, w.roleRaw);

    for (const collection of collections) {
      for (const passage of drills[collection]) {
        const parsed = parsePassage(collection, passage);
        for (const wordIndex of parsed.askedIndices) {
          const word = parsed.words[wordIndex]!;
          const shown = (field: AuditField) =>
            createAuditAttempt(parsed, { wordIndex, field }).rows.find((r) => r.wordIndex === wordIndex)!.chips.find((c) => c.field === field)!.label;
          const wrong = shortOf.get(shown('role'))!;
          expect(ROLE_GROUPS.some((g) => g.includes(wrong) && g.includes(word.roleRaw!)), `${word.text}: ${word.roleRaw} / ${wrong}`).toBe(false);
          if (word.mark === 'الفتح المقدر') expect(shown('mark')).not.toBe('الفتح');
        }
      }
    }
  });

  it('never uses Basran جر in generated drill pads or status labels', () => {
    for (const label of Object.values(STATUS_LABELS)) {
      expect(label).not.toContain('جر');
    }
    for (const pad of Object.values(SIGN_BY_STATUS)) {
      for (const opt of pad) {
        expect(opt.label).not.toContain('جر');
        expect(opt.value).not.toContain('جر');
      }
    }
  });
});

describe('TapeAttempt', () => {
  const m18 = drills.hikam.find((p) => p.id === 'm18')!;
  const m2 = drills.hikam.find((p) => p.id === 'm2')!;

  it('advances role → status → mark, handles soft-bounce misses, and credits only clean words', () => {
    const parsed = parsePassage('hikam', m18);
    let tape = createTapeAttempt(parsed, 0);

    // Word 0: الصَّبْرُ (مبتدأ / raf / الضمة الظاهرة) — clean
    expect(tape.slot).toBe('role');
    let res = tape.pick('فاعل');
    expect(res.hit).toBe(false);
    expect(res.next.slot).toBe('role'); // stays on slot
    tape = res.next;

    res = tape.pick('مبتدأ');
    expect(res.hit).toBe(true);
    tape = res.next;
    expect(tape.slot).toBe('status');

    tape = tape.pick('raf').next;
    expect(tape.slot).toBe('mark');
    tape = tape.pick('الضمة الظاهرة').next;

    // Word 1: مِفْتَاحُ (خبر المبتدأ / raf / الضمة الظاهرة) — clean
    expect(tape.activeWord?.index).toBe(1);
    tape = tape.pick('خبر المبتدأ').next;
    tape = tape.pick('raf').next;
    tape = tape.pick('الضمة الظاهرة').next;

    // Word 2: الفَرَجِ (مضاف إليه / khafd / الكسرة الظاهرة) — clean
    expect(tape.activeWord?.index).toBe(2);
    tape = tape.pick('مضاف إليه').next;
    tape = tape.pick('khafd').next;
    tape = tape.pick('الكسرة الظاهرة').next;

    expect(tape.finished).toBe(true);
    expect(tape.cleanCount).toBe(2);
    expect(tape.totalCount).toBe(3);

    const outcomes = tape.outcomes();
    expect(outcomes).toEqual([
      { key: 'drill/m18/0', wordIndex: 0, correct: false },
      { key: 'drill/m18/1', wordIndex: 1, correct: true },
      { key: 'drill/m18/2', wordIndex: 2, correct: true },
    ]);

    // Inspecting a word toggles its full i'rab view after completion.
    const inspected = tape.inspect(0);
    expect(inspected.inspectWord?.fullText).toBe('الصَّبْرُ');
    expect(inspected.inspect(0).inspectWord).toBeNull();
  });

  it('branches cleanly to mabni built-on pads and omits conflicting khafd distractors', () => {
    const parsed = parsePassage('hikam', m2);
    let tape = createTapeAttempt(parsed, 1);

    // مَنْ: مبتدأ / mabni / السكون
    tape = tape.pick('مبتدأ').next;
    tape = tape.pick('mabni').next;
    expect(tape.slot).toBe('mark');
    expect(tape.options.map((o) => o.value)).toEqual(SIGN_BY_STATUS.mabni.map((o) => o.value));
    tape = tape.pick('السكون').next;

    // جَدَّ: فعل ماضٍ / mabni / الفتح
    tape = tape.pick('فعل ماضٍ').next;
    tape = tape.pick('mabni').next;
    tape = tape.pick('الفتح').next;
    expect(tape.finished).toBe(false);

    // m18 contains مضاف إليه; ensure اسم مخفوض بحرف is not added as a distractor.
    const m18Tape = createTapeAttempt(parsePassage('hikam', m18), 0);
    expect(m18Tape.options.some((o) => o.value === 'اسم مخفوض بحرف')).toBe(false);
  });

  it('updates faded text via withFade without losing in-progress state', () => {
    const parsed = parsePassage('hikam', m18);
    let tape = createTapeAttempt(parsed, 0);
    tape = tape.pick('مبتدأ').next;
    const faded = tape.withFade(2);
    expect(faded.formula.role).toBe('مبتدأ');
    expect(faded.slot).toBe('status');
    expect(faded.words[0]!.text).not.toBe(parsed.words[0]!.text);
  });
});

describe('AuditAttempt', () => {
  const m18 = drills.hikam.find((p) => p.id === 'm18')!;

  it('emits an outcome only for the mutated word on a clean or missed hit', () => {
    const parsed = parsePassage('hikam', m18);
    let audit = createAuditAttempt(parsed, { wordIndex: 0, field: 'status' }, 1); // raf -> nasb
    expect(audit.hasError).toBe(true);

    // Tapping a valid chip soft-bounces and marks the mutated word dirty.
    let res = audit.tapChip(1, 'status');
    expect(res.hit).toBe(false);
    audit = res.next;

    // Tapping "All correct" also fails and sets wrongAllRight.
    res = audit.tapAllRight();
    expect(res.hit).toBe(false);
    expect(res.next.wrongAllRight).toBe(true);
    audit = res.next;

    // Hitting the actual mutated chip resolves the round with an inline fix.
    res = audit.tapChip(0, 'status');
    expect(res.hit).toBe(true);
    audit = res.next;
    expect(audit.resolved).toBe(true);
    expect(audit.rows[0]!.chips.find((c) => c.field === 'status')?.fixLabel).toBe('مرفوع');
    expect(audit.outcomes()).toEqual([{ key: 'drill/m18/0', wordIndex: 0, correct: false }]);
  });

  it('emits empty outcomes on a clean round so untouched words never inflate mastery', () => {
    const parsed = parsePassage('hikam', m18);
    const audit = createAuditAttempt(parsed, null, 1);
    expect(audit.hasError).toBe(false);
    const res = audit.tapAllRight();
    expect(res.hit).toBe(true);
    expect(res.next.outcomes()).toEqual([]);
  });
});

describe('planAudits', () => {
  it('hides errors at no fixed round, word or field', () => {
    const passages = drills.hikam.map((p) => parsePassage('hikam', p)).filter((p) => p.askedIndices.length > 1).slice(0, 8);
    const cleanAt = new Set<number>();
    const wordAt = new Set<number>();
    const fieldAt = new Set<AuditField>();
    for (let run = 0; run < 200; run++) {
      const plans = planAudits(passages, Math.random);
      expect(plans.filter((p) => p === null)).toHaveLength(2);
      // Six errors: each field comes twice.
      for (const field of ['role', 'status', 'mark']) expect(plans.filter((p) => p?.field === field)).toHaveLength(2);
      plans.forEach((p, i) => {
        if (!p) cleanAt.add(i);
        else expect(passages[i]!.askedIndices).toContain(p.wordIndex);
      });
      if (plans[0]) {
        wordAt.add(plans[0].wordIndex);
        fieldAt.add(plans[0].field);
      }
    }
    expect(cleanAt.size).toBe(8);
    expect(wordAt.size).toBe(passages[0]!.askedIndices.length);
    expect(fieldAt.size).toBe(3);
  });
});

describe('createPassageDrillSession', () => {
  it('filters to open words in drill mode, records Leitner outcomes, and keeps free mode safe for locked words', async () => {
    const clock = createClock(Date.UTC(2026, 0, 1));
    const progress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
      clock: clock.now,
    });

    // Unlock prerequisites for m18 (raf-damma, mubtada, khafd, idafa).
    for (const id of ['raf-damma', 'mubtada', 'khafd', 'idafa']) {
      progress.record({ type: 'quiz', lessonId: id, share: 1 });
    }
    const beforeMastery = progress.snapshot().lessons.get('mubtada')!.mastery;

    let steps = 0;
    let session = createPassageDrillSession({
      style: 'tape',
      collection: 'hikam',
      free: false,
      harakat: 'fade',
      progress,
      rng: fixedRng,
      onStep: () => steps++,
    });

    expect(session.queue.total).toBeGreaterThan(0);
    const first = session.queue.current!.passage;
    let tape = session.attempt as ReturnType<typeof createTapeAttempt>;

    // All asked words must be open in drill mode.
    for (const idx of first.askedIndices) {
      expect(progress.missingFor(first.words[idx]!.raw)).toHaveLength(0);
    }

    // Complete first passage cleanly.
    while (!tape.finished) {
      const w = first.words[tape.activeWord!.index]!;
      const value =
        tape.slot === 'role' ? w.roleRaw! : tape.slot === 'status' ? w.status! : w.mark!;
      tape = tape.pick(value).next;
    }

    session = session.commit(tape);
    expect(session.attempt).toBe(tape); // preserves finished attempt for inspect view
    expect(passageScore(session).clean).toBe(first.askedIndices.length);
    for (const idx of first.askedIndices) {
      expect(progress.question(`drill/${first.id}/${idx}`).box).toBe(1);
    }

    session = session.advance();
    expect(steps).toBe(1);
    expect(session.queue.at).toBe(1);

    // Free mode asks all askable words but never writes progress for locked words.
    const freshProgress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
      clock: clock.now,
    });
    const freeSession = createPassageDrillSession({
      style: 'tape',
      collection: 'hikam',
      free: true,
      harakat: 'fade',
      progress: freshProgress,
      rng: fixedRng,
    });
    let freeTape = freeSession.attempt as ReturnType<typeof createTapeAttempt>;
    const freePassage = freeSession.queue.current!.passage;
    while (!freeTape.finished) {
      const w = freePassage.words[freeTape.activeWord!.index]!;
      const value =
        freeTape.slot === 'role' ? w.roleRaw! : freeTape.slot === 'status' ? w.status! : w.mark!;
      freeTape = freeTape.pick(value).next;
    }
    expect(freeTape.outcomes()).toEqual([]); // zero open words -> zero mastery mutations
    expect(progress.snapshot().lessons.get('mubtada')!.mastery).toBeGreaterThanOrEqual(beforeMastery);
  });

  it('pools across collections when lessonId is provided and only asks open words needing that lesson', async () => {
    const progress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
      clock: createClock(Date.UTC(2026, 0, 1)).now,
    });
    for (const id of ['raf-damma', 'mubtada', 'khafd', 'idafa']) {
      progress.record({ type: 'quiz', lessonId: id, share: 1 });
    }
    const session = createPassageDrillSession({
      style: 'tape',
      lessonId: 'mubtada',
      free: false,
      harakat: 'fade',
      progress,
      rng: fixedRng,
    });
    expect(session.queue.total).toBeGreaterThan(0);
    const first = session.queue.current!.passage;
    for (const idx of first.askedIndices) {
      const w = first.words[idx]!.raw;
      expect(w.needs).toContain('mubtada');
      expect(progress.missingFor(w)).toHaveLength(0);
    }
  });

  it('floors Spot Error default fade at 1 when harakat fading is enabled', async () => {
    const progress = await openLearnerProgress({
      storage: createMemoryStorage(),
      curriculum: appCurriculum,
      clock: createClock(Date.UTC(2026, 0, 1)).now,
    });
    const session = createPassageDrillSession({
      style: 'audit',
      collection: 'hikam',
      free: true,
      harakat: 'fade',
      progress,
      rng: fixedRng,
    });
    expect(session.queue.current?.fade).toBe(1);
  });
});
