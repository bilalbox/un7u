import { describe, expect, it, vi } from 'vitest';
import { loadExplanation } from '../src/content';
import { appCurriculum } from '../src/lib/curriculum';
import { createLessonStudy } from '../src/lib/lesson';
import { openLearnerProgress } from '../src/lib/progress';

describe('Lesson Study state machine', () => {
  it('orders cards and examples according to examplesFirst and clamps stale persisted steps', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const examplesFirstLesson = appCurriculum.lessons.find((l) => l.examplesFirst && l.examples.length > 0)!;
    const standardLesson = appCurriculum.lessons.find((l) => !l.examplesFirst && l.matn)!;

    const exFirstExplained = await loadExplanation(examplesFirstLesson.id, 'en');
    const stdExplained = await loadExplanation(standardLesson.id, 'en');

    // Stale persisted step beyond total clamps to summary (last step)
    progress.record({ type: 'step', lessonId: examplesFirstLesson.id, step: 999 });
    const clamped = createLessonStudy(examplesFirstLesson, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: false,
    });
    const clampedView = clamped.view(exFirstExplained, 'jarr');
    expect(clampedView.isLast).toBe(true);
    expect(clampedView.current.kind).toBe('summary');

    // Step 1 on an examplesFirst lesson is an Example, whereas step 1 on a standard lesson is a Card
    progress.record({ type: 'step', lessonId: examplesFirstLesson.id, step: 1 });
    const exStudy = createLessonStudy(examplesFirstLesson, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: false,
    });
    expect(exStudy.view(exFirstExplained, 'jarr').current.kind).toBe('example');

    progress.record({ type: 'step', lessonId: standardLesson.id, step: 1 });
    const cardStudy = createLessonStudy(standardLesson, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: false,
    });
    expect(cardStudy.view(stdExplained, 'jarr').current.kind).toBe('card');
  });

  it('runs Warm-Up once between step 0 and step 1 in non-Arabic mode, and skips it in Arabic-only mode', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const onStep = vi.fn();
    const lesson = appCurriculum.getLesson('fil-fail')!;
    const explained = await loadExplanation(lesson.id, 'en');

    let study = createLessonStudy(lesson, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: false,
      onStep,
    });
    expect(study.phase).toBe('studying');
    expect(study.warmUpWords.length).toBeGreaterThan(0);
    expect(study.view(explained, 'jarr').current).toMatchObject({
      kind: 'intro',
      warmUpWordCount: study.warmUpWords.length,
    });

    // Starting enters Warm-Up and invokes onStep
    study = study.start();
    expect(study.phase).toBe('warmup');
    expect(onStep).toHaveBeenCalledTimes(1);

    // Finishing Warm-Up advances to step 1 and persists progress
    study = study.finishWarmUp();
    expect(study.phase).toBe('studying');
    expect(study.step).toBe(1);
    expect(progress.snapshot().lessons.get(lesson.id)?.step).toBe(1);

    // Navigating back to step 0 and starting again does NOT re-enter Warm-Up
    study = study.back();
    expect(study.step).toBe(0);
    expect(study.view(explained, 'jarr').current).toMatchObject({ kind: 'intro', warmUpWordCount: 0 });
    study = study.start();
    expect(study.phase).toBe('studying');
    expect(study.step).toBe(1);

    // Arabic-only mode skips Warm-Up completely
    const arProgress = await openLearnerProgress({ curriculum: appCurriculum });
    let arStudy = createLessonStudy(lesson, {
      progress: arProgress,
      meaningLocale: 'ar',
      hasHelpLocale: false,
    });
    expect(arStudy.warmUpWords).toEqual([]);
    arStudy = arStudy.start();
    expect(arStudy.phase).toBe('studying');
    expect(arStudy.step).toBe(1);
  });

  it('shows the Matn Kufan-term note only when terms === jarr and the Matn mentions خفض/مخفوض', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const lessonWithKhafd = appCurriculum.lessons.find((l) => l.matn && /خفض|مخفوض/.test(l.matn.replace(/[\u064b-\u065f]/g, '')))!;
    const explained = await loadExplanation(lessonWithKhafd.id, 'en');
    const matnStep = 1 + explained.content.cards.length + lessonWithKhafd.examples.length;
    progress.record({ type: 'step', lessonId: lessonWithKhafd.id, step: matnStep });

    const study = createLessonStudy(lessonWithKhafd, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: false,
    });

    const jarrView = study.view(explained, 'jarr');
    expect(jarrView.current).toMatchObject({ kind: 'matn', showKufanTermNote: true });
    const khafdView = study.view(explained, 'khafd');
    expect(khafdView.current).toMatchObject({ kind: 'matn', showKufanTermNote: false });
  });

  it('gates the one-time help-toggle hint and exposes lesson-drill eligibility', async () => {
    const progress = await openLearnerProgress({ curriculum: appCurriculum });
    const hal = appCurriculum.getLesson('hal')!;

    const first = createLessonStudy(hal, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: true,
    });
    expect(first.showHelpHint).toBe(true);
    expect(first.canDrillLesson).toBe(false);
    first.acknowledgeHelpHint();
    expect(progress.snapshot().hints.has('help-toggle')).toBe(true);

    // Unlock lesson-targeted drills
    progress.record({ type: 'quiz', lessonId: 'nasb-fatha', share: 1 });
    progress.record({ type: 'quiz', lessonId: 'hal', share: 1 });

    const second = createLessonStudy(hal, {
      progress,
      meaningLocale: 'en',
      hasHelpLocale: true,
    });
    expect(second.showHelpHint).toBe(false);
    expect(second.canDrillLesson).toBe(true);
  });
});
